package com.nikkitown.blocktown;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InterruptedIOException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.CompletionService;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import javax.net.ssl.HttpsURLConnection;

/**
 * Discovery and signed manifests stay on the configured update origin. Only
 * a signature-verified file entry may select an external HTTPS delivery URL.
 * Redirects cannot downgrade to HTTP. Signature, size and SHA-256 checks still
 * precede staging; activation remains an explicit user decision.
 */
public final class AndroidOverlayDownloader {
    public static final long MAX_MANIFEST_BYTES = 2L * 1024L * 1024L;
    public static final long MAX_FILE_BYTES = 128L * 1024L * 1024L;
    public static final long MAX_PACKAGE_BYTES = 256L * 1024L * 1024L;
    private static final int MAX_REDIRECTS = 5;
    private static final int MAX_DOWNLOAD_ATTEMPTS = 3;
    private final int connectTimeoutMs, readTimeoutMs;
    private final long checkTimeoutMs, fileTimeoutMs, packageTimeoutMs;
    private volatile long deadlineNanos;
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private final Set<HttpURLConnection> connections = Collections.synchronizedSet(new HashSet<>());
    private final AtomicLong downloadedBytes = new AtomicLong();
    private final AtomicLong completedFiles = new AtomicLong();
    private volatile long totalBytes;
    private volatile int totalFiles;
    private volatile boolean stageStarted;
    private volatile String progressPhase = "";
    private volatile Runnable progressListener;
    public void setProgressListener(Runnable listener) { progressListener = listener; }
    public long getDownloadedBytes() { return downloadedBytes.get(); }
    public long getTotalBytes() { return totalBytes; }
    public long getCompletedFiles() { return completedFiles.get(); }
    public int getTotalFiles() { return totalFiles; }
    public String getProgressPhase() { return progressPhase; }
    public boolean canCancel() { return !stageStarted && !cancelled.get(); }
    public void cancel() {
        if (stageStarted) return;
        cancelled.set(true);
        disconnectAll();
    }
    private void reportProgress() { Runnable listener = progressListener; if (listener != null) listener.run(); }
    private void begin(long timeout) {
        cancelled.set(false); stageStarted = false; downloadedBytes.set(0); completedFiles.set(0);
        totalBytes = 0; totalFiles = 0; progressPhase = "connecting";
        deadlineNanos = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeout); reportProgress();
    }
    private void ensureRunning() throws IOException {
        if (cancelled.get() || Thread.currentThread().isInterrupted()) throw new InterruptedIOException("update cancelled");
        if (System.nanoTime() >= deadlineNanos) throw new InterruptedIOException("update deadline exceeded");
    }
    private int remainingTimeout(int maximum, long until) throws IOException {
        ensureRunning(); long ms = TimeUnit.NANOSECONDS.toMillis(Math.min(deadlineNanos, until) - System.nanoTime());
        if (ms <= 0) throw new InterruptedIOException("update deadline exceeded");
        return (int)Math.max(1L, Math.min(maximum, ms));
    }
    private final Context context;
    private final AndroidOverlayManager manager;
    private volatile String lastError = "";

    public AndroidOverlayDownloader(Context context, AndroidOverlayManager manager) {
        this(context, manager, 6_000, 8_000, 20_000L, 30_000L, 180_000L);
    }
    // Short limits are injectable only from the package-local fault-injection probe.
    AndroidOverlayDownloader(Context context, AndroidOverlayManager manager, int connect, int read, long check, long file, long pack) {
        this.context = context.getApplicationContext(); this.manager = manager;
        connectTimeoutMs = connect; readTimeoutMs = read; checkTimeoutMs = check;
        fileTimeoutMs = file; packageTimeoutMs = pack;
    }
    public String getLastError() { return lastError; }

    /** Fetch and verify a compatible signed manifest without downloading files. */
    public JSONObject check(URL manifestUrl) {
        lastError = ""; begin(checkTimeoutMs);
        try {
            FetchedManifest fetched = fetchManifest(manifestUrl);
            if (!manager.isBaselineCompatible(fetched.manifest)) throw new IOException("overlay baseline mismatch");
            return fetched.manifest;
        } catch (Exception error) { recordError(error); return null; }
    }
    public JSONObject checkLatest(URL latestUrl) {
        lastError = ""; begin(checkTimeoutMs);
        try { return selectLatest(latestUrl).manifest; }
        catch (Exception error) { recordError(error); return null; }
    }
    /** Downloads and stages a signed manifest. Must run off the UI thread. */
    public boolean update(URL manifestUrl) {
        lastError = ""; begin(packageTimeoutMs);
        try {
            FetchedManifest fetched = fetchManifest(manifestUrl);
            if (!manager.isBaselineCompatible(fetched.manifest)) throw new IOException("overlay baseline mismatch");
            return stageManifest(fetched);
        } catch (Exception error) { recordError(error); return false; }
    }
    public boolean updateLatest(URL latestUrl) {
        lastError = ""; begin(packageTimeoutMs);
        try { return stageManifest(selectLatest(latestUrl)); }
        catch (Exception error) { recordError(error); return false; }
    }
    private void recordError(Exception error) {
        lastError = cancelled.get() ? "update cancelled" : error.getMessage() == null ? error.getClass().getSimpleName() : error.getMessage();
    }
    private static final class FetchedManifest {
        final URL url; final byte[] bytes; final JSONObject manifest;
        FetchedManifest(URL url, byte[] bytes, JSONObject manifest) {
            this.url = url; this.bytes = bytes; this.manifest = manifest;
        }
    }
    private FetchedManifest fetchManifest(URL url) throws Exception {
        byte[] bytes = readBytes(openHttps(url, false), MAX_MANIFEST_BYTES);
        JSONObject manifest = new JSONObject(new String(bytes, java.nio.charset.StandardCharsets.UTF_8));
        if (!manager.hasValidManifestStructure(manifest)) throw new IOException("invalid overlay manifest");
        if (!manager.verifyManifestSignature(manifest)) throw new IOException("manifest signature rejected");
        return new FetchedManifest(url, bytes, manifest);
    }
    private FetchedManifest selectLatest(URL latestUrl) throws Exception {
        JSONObject metadata = readJsonObject(latestUrl);
        FetchedManifest primary = fetchManifest(resolveManifestUrl(latestUrl, metadata, "manifestUrl"));
        String advertised = metadata.optString("version", "");
        if (!advertised.isEmpty() && !advertised.equals(primary.manifest.optString("version", ""))) {
            throw new IOException("update metadata version mismatch");
        }
        if (manager.isBaselineCompatible(primary.manifest)) return primary;
        if (metadata.optString("fullManifestUrl", "").isEmpty()) throw new IOException("overlay baseline mismatch");
        FetchedManifest full = fetchManifest(resolveManifestUrl(latestUrl, metadata, "fullManifestUrl"));
        if (!AndroidOverlayManager.isFullManifest(full.manifest)
            || !primary.manifest.getString("version").equals(full.manifest.optString("version", ""))) {
            throw new IOException("full overlay fallback mismatch");
        }
        return full;
    }
    private JSONObject readJsonObject(URL url) throws Exception {
        byte[] bytes = readBytes(openHttps(url, false), MAX_MANIFEST_BYTES);
        JSONObject metadata = new JSONObject(new String(bytes, java.nio.charset.StandardCharsets.UTF_8));
        if (!"nikki-block-town-android".equals(metadata.optString("product", ""))) {
            throw new IOException("update metadata product mismatch");
        }
        return metadata;
    }
    private URL resolveManifestUrl(URL latestUrl, JSONObject metadata, String field) throws Exception {
        String value = metadata.optString(field, "");
        if (value.isEmpty()) throw new IOException("update metadata missing " + field);
        URL resolved = new URL(latestUrl, value); requireHttps(resolved);
        if (!sameOrigin(latestUrl, resolved)) throw new IOException("update manifest origin mismatch");
        return resolved;
    }
    private boolean stageManifest(FetchedManifest fetched) throws Exception {
        File packageDirectory = null; ExecutorService workers = null;
        try {
            ensureRunning();
            packageDirectory = new File(context.getCacheDir(), "overlay-download-" + UUID.randomUUID());
            if (!packageDirectory.mkdirs()) throw new IOException("cannot create download directory");
            writeBytes(new File(packageDirectory, "manifest.json"), fetched.bytes);
            JSONArray files = fetched.manifest.getJSONArray("files");
            totalFiles = files.length(); totalBytes = 0L;
            for (int i = 0; i < files.length(); i++) {
                long size = files.getJSONObject(i).optLong("size", -1L);
                if (size < 0L || size > MAX_FILE_BYTES || totalBytes > MAX_PACKAGE_BYTES - size) throw new IOException("overlay package too large");
                totalBytes += size;
            }
            File cache = new File(context.getCacheDir(), "overlay-verified-downloads");
            if (!cache.isDirectory() && !cache.mkdirs()) throw new IOException("cannot create download cache");
            trimCache(cache);
            progressPhase = "downloading"; reportProgress();
            workers = Executors.newFixedThreadPool(3);
            CompletionService<Void> jobs = new ExecutorCompletionService<>(workers);
            final File packageRoot = packageDirectory;
            for (int i = 0; i < files.length(); i++) {
                final JSONObject item = files.getJSONObject(i);
                jobs.submit(() -> {
                    ensureRunning();
                    String relative = AndroidOverlayManager.normaliseRelativePath(item.getString("path"));
                    if (relative == null) throw new IOException("invalid overlay path");
                    long size = item.getLong("size"); String hash = item.getString("sha256");
                    if (!hash.matches("[a-fA-F0-9]{64}")) throw new IOException("invalid resource hash");
                    File target = new File(packageRoot, relative).getCanonicalFile();
                    if (!target.getPath().startsWith(packageRoot.getCanonicalPath() + File.separator)) throw new IOException("overlay path escaped package");
                    File parent = target.getParentFile();
                    if (parent != null && !parent.isDirectory() && !parent.mkdirs() && !parent.isDirectory()) throw new IOException("cannot create package path");
                    URL fileUrl = resolveFileUrl(fetched.url, relative, item); File saved = new File(cache, fetched.manifest.optString("version", "") + "-" + hash.toLowerCase() + "-" + size + ".bin");
                    if (validFile(saved, size, hash)) {
                        Files.copy(saved.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
                        downloadedBytes.addAndGet(size);
                    } else {
                        File active = item.has("url") ? null : manager.resolve(relative);
                        if (validFile(active, size, hash)) {
                            Files.copy(active.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
                            downloadedBytes.addAndGet(size);
                        } else downloadWithRetry(fileUrl, target, size);
                        if (!validFile(target, size, hash)) throw new IOException("resource hash mismatch: " + relative);
                        // Cache only bytes verified against the signed manifest. Disk-full cache
                        // failure is optional; staging still validates the entire package again.
                        try { Files.copy(target.toPath(), saved.toPath(), StandardCopyOption.REPLACE_EXISTING); }
                        catch (IOException ignored) { }
                    }
                    ensureRunning(); completedFiles.incrementAndGet(); reportProgress(); return null;
                });
            }
            for (int i = 0; i < files.length(); i++) {
                ensureRunning();
                java.util.concurrent.Future<Void> ready = jobs.poll(remainingTimeout(Integer.MAX_VALUE, deadlineNanos), TimeUnit.MILLISECONDS);
                if (ready == null) throw new InterruptedIOException("update deadline exceeded");
                try { ready.get(); } catch (java.util.concurrent.ExecutionException error) {
                    Throwable cause = error.getCause(); if (cause instanceof Exception) throw (Exception)cause; throw error;
                }
            }
            ensureRunning(); stageStarted = true; progressPhase = "verifying"; reportProgress();
            if (!manager.stagePackageDirectory(packageDirectory)) {
                String reason = manager.getLastError();
                throw new IOException(reason.isEmpty() ? "overlay staging rejected" : reason);
            }
            return true;
        } finally {
            if (workers != null) {
                workers.shutdownNow();
                disconnectAll();
                if (!workers.awaitTermination(readTimeoutMs + connectTimeoutMs + 1000L, TimeUnit.MILLISECONDS)) {
                    // Do not delete a directory while a network worker could still write to it.
                    packageDirectory = null;
                }
            }
            if (packageDirectory != null) deleteTree(packageDirectory);
        }
    }
    private static boolean validFile(File file, long size, String hash) throws Exception {
        if (file == null || !file.isFile() || file.length() != size) return false;
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new java.io.FileInputStream(file)) {
            byte[] bytes = new byte[64 * 1024]; int count;
            while ((count = input.read(bytes)) != -1) digest.update(bytes, 0, count);
        }
        StringBuilder actual = new StringBuilder();
        for (byte value : digest.digest()) actual.append(String.format(java.util.Locale.ROOT, "%02x", value & 255));
        return actual.toString().equalsIgnoreCase(hash);
    }
    private static void trimCache(File cache) {
        File[] entries = cache.listFiles(); if (entries == null) return;
        java.util.Arrays.sort(entries, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        long retained = 0;
        for (File entry : entries) if (entry.isFile()) {
            if (System.currentTimeMillis() - entry.lastModified() > 7L * 86400000L || retained + entry.length() > MAX_PACKAGE_BYTES) entry.delete();
            else retained += entry.length();
        }
    }
    private static URL resolveFileUrl(URL manifestUrl, String relative, JSONObject item) throws Exception {
        if (!item.has("url")) return sameOriginUrl(manifestUrl, relative);
        // Absolute URL only. This field is part of the signed payload.
        URL resolved = new URL(item.getString("url")); requireHttps(resolved); return resolved;
    }
    private static URL sameOriginUrl(URL manifestUrl, String relative) throws Exception {
        URL resolved = new URL(manifestUrl, relative); requireHttps(resolved);
        if (!sameOrigin(manifestUrl, resolved)) throw new IOException("overlay file origin mismatch");
        return resolved;
    }
    private static boolean sameOrigin(URL left, URL right) {
        int leftPort = left.getPort() < 0 ? left.getDefaultPort() : left.getPort();
        int rightPort = right.getPort() < 0 ? right.getDefaultPort() : right.getPort();
        return left.getHost().equalsIgnoreCase(right.getHost()) && leftPort == rightPort;
    }
    private void disconnectAll() {
        List<HttpURLConnection> snapshot;
        synchronized (connections) { snapshot = new ArrayList<>(connections); }
        for (HttpURLConnection connection : snapshot) disconnect(connection);
    }
    private void disconnect(HttpURLConnection connection) { connections.remove(connection); connection.disconnect(); }
    private URLConnection openHttps(URL url, boolean allowCrossOriginRedirects) throws IOException {
        ensureRunning(); requireHttps(url); URL current = url; Set<String> visited = new HashSet<>();
        for (int redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
            if (!visited.add(current.toExternalForm())) throw new IOException("download redirect loop");
            URLConnection opened = current.openConnection();
            if (!(opened instanceof HttpsURLConnection)) throw new IOException("overlay updates require HTTPS");
            HttpsURLConnection connection = (HttpsURLConnection) opened;
            connections.add(connection);
            connection.setConnectTimeout(remainingTimeout(connectTimeoutMs, deadlineNanos));
            connection.setReadTimeout(remainingTimeout(readTimeoutMs, deadlineNanos));
            connection.setInstanceFollowRedirects(false); connection.setRequestMethod("GET");
            connection.setRequestProperty("Accept", "application/json, application/octet-stream");
            connection.setRequestProperty("Accept-Encoding", "identity");
            int status;
            try { status = connection.getResponseCode(); }
            catch (IOException error) { disconnect(connection); throw error; }
            if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                String location = connection.getHeaderField("Location"); disconnect(connection);
                if (redirects == MAX_REDIRECTS || location == null || location.trim().isEmpty()) throw new IOException("download redirect limit or missing location");
                URL next = new URL(current, location); requireHttps(next);
                if (!allowCrossOriginRedirects && !sameOrigin(url, next)) throw new IOException("update manifest redirect origin mismatch");
                current = next; continue;
            }
            // No Range was requested; partial responses cannot form a package.
            if (status != 200) { disconnect(connection); throw new IOException("download HTTP " + status); }
            return connection;
        }
        throw new IOException("download redirect limit");
    }
    private void downloadWithRetry(URL url, File target, long expectedSize) throws Exception {
        for (int attempt = 0; attempt < MAX_DOWNLOAD_ATTEMPTS; attempt++) {
            ensureRunning();
            try { downloadTo(url, target, expectedSize); return; }
            catch (IOException error) {
                if (target.exists()) target.delete();
                ensureRunning();
                String message = error.getMessage() == null ? "" : error.getMessage();
                if (message.contains("size mismatch") || message.contains("too large") || message.matches(".*HTTP (400|401|403|404|410).*")) throw error;
                if (attempt + 1 == MAX_DOWNLOAD_ATTEMPTS) throw error;
                Thread.sleep(250L * (attempt + 1));
            }
        }
    }
    private void downloadTo(URL url, File target, long expectedSize) throws Exception {
        URLConnection connection = openHttps(url, true); long written = 0L; boolean complete = false;
        long fileDeadline = Math.min(deadlineNanos, System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(fileTimeoutMs));
        try {
            long declared = connection.getContentLengthLong();
            if (declared >= 0L && declared != expectedSize) throw new IOException("resource size mismatch");
            try (InputStream input = new BufferedInputStream(connection.getInputStream());
                 java.io.OutputStream output = new BufferedOutputStream(new FileOutputStream(target))) {
                byte[] buffer = new byte[64 * 1024]; int count;
                while ((count = input.read(buffer)) != -1) {
                    connection.setReadTimeout(remainingTimeout(readTimeoutMs, fileDeadline));
                    written += count; downloadedBytes.addAndGet(count); reportProgress();
                    if (written > expectedSize || written > MAX_FILE_BYTES) throw new IOException("resource too large");
                    output.write(buffer, 0, count);
                }
            }
            if (written != expectedSize) throw new IOException("resource truncated");
            complete = true;
        } finally {
            if (!complete) downloadedBytes.addAndGet(-written);
            if (connection instanceof HttpURLConnection) disconnect((HttpURLConnection) connection);
        }
    }
    private byte[] readBytes(URLConnection connection, long maxBytes) throws Exception {
        try {
            if (connection.getContentLengthLong() > maxBytes) throw new IOException("manifest too large");
            try (InputStream input = new BufferedInputStream(connection.getInputStream());
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[16 * 1024]; int count;
                while ((count = input.read(buffer)) != -1) {
                    connection.setReadTimeout(remainingTimeout(readTimeoutMs, deadlineNanos));
                    if (output.size() + count > maxBytes) throw new IOException("manifest too large");
                    output.write(buffer, 0, count);
                }
                return output.toByteArray();
            }
        } finally { if (connection instanceof HttpURLConnection) disconnect((HttpURLConnection) connection); }
    }
    private static void writeBytes(File file, byte[] bytes) throws IOException {
        File parent = file.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs() && !parent.isDirectory()) throw new IOException("cannot create package directory");
        try (java.io.OutputStream output = new BufferedOutputStream(new FileOutputStream(file))) { output.write(bytes); }
    }
    private static void requireHttps(URL url) throws IOException {
        if (url == null || !"https".equalsIgnoreCase(url.getProtocol()) || url.getHost().isEmpty()
            || url.getUserInfo() != null || url.getRef() != null) {
            throw new IOException("overlay updates require HTTPS without credentials or fragments");
        }
    }
    private static void deleteTree(File file) {
        if (file == null || !file.exists()) return;
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteTree(child);
        // Only the private cache package is disposable; cleanup cannot mask a result.
        file.delete();
    }
}
