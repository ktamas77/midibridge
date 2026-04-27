// In-memory request/message counters surfaced via /stats.

export class Stats {
  constructor() {
    this.startedAt = Date.now();
    this.requestCount = 0;
    this.messageCount = 0;
    this.errorCount = 0;
    this.lastRequestAt = null;
    this.lastError = null;
    this.byType = Object.create(null);
    this.byPort = Object.create(null);
  }

  recordRequest() {
    this.requestCount += 1;
    this.lastRequestAt = Date.now();
  }

  recordMessage(type, port) {
    this.messageCount += 1;
    this.byType[type] = (this.byType[type] ?? 0) + 1;
    if (port) this.byPort[port] = (this.byPort[port] ?? 0) + 1;
  }

  recordError(message) {
    this.errorCount += 1;
    this.lastError = { message: String(message), at: Date.now() };
  }

  snapshot() {
    return {
      startedAt: this.startedAt,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      requestCount: this.requestCount,
      messageCount: this.messageCount,
      errorCount: this.errorCount,
      lastRequestAt: this.lastRequestAt,
      lastError: this.lastError,
      byType: { ...this.byType },
      byPort: { ...this.byPort },
    };
  }
}
