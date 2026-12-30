// A room sends full snapshots. A close can also travel ahead of a long furniture transfer.
// Neither the revision nor a receipt belongs to player progress.
export class VisitDelivery {
  constructor(refresh) {
    this.refresh = refresh;
    this.reset();
  }

  reset() {
    clearTimeout(this.timer);
    this.timer = null;
    this.sent = 0;
    this.receipts = null;
    this.received = 0;
    this.closedAt = 0;
    this.status = 'idle';
  }

  setStatus(status) {
    clearTimeout(this.timer);
    this.timer = null;
    this.status = status;
    this.refresh();
  }

  // 老端没有回执时，收到入场后才能发送的招呼或点赞才可记为来客。
  get legacyVisit() {
    return this.receipts === false && ['waiting', 'unconfirmed'].includes(this.status);
  }

  // Only a fully transmitted revision starts the receipt deadline.
  begin() {
    ++this.sent;
    this.setStatus('sending');
    return this.sent;
  }

  transmitted(rev) {
    if (!rev || rev !== this.sent || this.status !== 'sending') return;
    this.setStatus('waiting');
    this.timer = setTimeout(() => this.setStatus('unconfirmed'), 8000);
  }

  confirm(rev) {
    if (!rev || rev !== this.sent || !['waiting', 'unconfirmed'].includes(this.status)) return false;
    this.receipts = true;
    this.setStatus('confirmed');
    return true;
  }

  // Older hosts omit rev. After the first numbered update, unnumbered data is stale.
  accept({ rev }) {
    if (!rev) return !this.received && !this.closedAt;
    if (rev <= this.received || rev < this.closedAt) return false;
    this.received = rev;
    return true;
  }

  hide(rev) {
    if (rev < this.received || rev <= this.closedAt) return false;
    this.closedAt = rev;
    return true;
  }

  roomFor(snapshot) {
    if (this.closedAt && (snapshot.rev || 0) <= this.closedAt) return null;
    return snapshot.interior || null;
  }
}
