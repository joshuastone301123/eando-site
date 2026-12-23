(function (root) {
  // Five pendulums that collide. A held ball is kinematic: it follows tgt[i] and pushes or blocks the others.
  function Cradle(n) {
    this.n = n || 5;
    this.th = new Array(this.n).fill(0);
    this.om = new Array(this.n).fill(0);
    this.tgt = new Array(this.n).fill(0);
    this.k = 8.2;       // g / L, sets the swing period
    this.damp = 0.012;  // air drag, per second
    this.e = 0.985;     // bounciness of a collision
    this.hold = [];
    this.gone = [];
    this.onHit = null;
    this.hits = 0;
    this.seed = 1;
    this.cap = 1.15;    // no free ball ever swings past this angle
    this.ext = null;    // optional per-ball push (rad/s^2), used for the idle sway
  }
  Cradle.prototype.rnd = function () { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; };
  Cradle.prototype.step = function (dt) {
    if (dt <= 0) return;
    var n = this.n, h = 1 / 600, steps = Math.max(1, Math.round(dt / h)), i, s, th0 = [];
    h = dt / steps;
    for (i = 0; i < n; i++) {
      th0[i] = this.th[i];
      if (this.hold[i]) { var hv = (this.tgt[i] - this.th[i]) / dt; this.om[i] = this.om[i] * 0.5 + hv * 0.5; }
    }
    for (s = 1; s <= steps; s++) {
      for (i = 0; i < n; i++) {
        if (this.gone[i]) continue;
        if (this.hold[i]) { this.th[i] = th0[i] + (this.tgt[i] - th0[i]) * s / steps; continue; }
        this.om[i] += (-this.k * Math.sin(this.th[i]) - this.damp * this.om[i] + (this.ext ? this.ext[i] : 0)) * h;
        this.th[i] += this.om[i] * h;
      }
      this.solve();
    }
    var Emax = this.k * (1 - Math.cos(this.cap));
    for (i = 0; i < n; i++) {
      if (this.hold[i] || this.gone[i]) continue;
      var E = 0.5 * this.om[i] * this.om[i] + this.k * (1 - Math.cos(this.th[i]));
      if (E > Emax) {
        if (Math.abs(this.th[i]) >= this.cap) { this.th[i] = this.th[i] > 0 ? this.cap : -this.cap; if (this.om[i] * this.th[i] > 0) this.om[i] = 0; }
        else { var ke = Math.max(0, Emax - this.k * (1 - Math.cos(this.th[i]))); this.om[i] = (this.om[i] > 0 ? 1 : -1) * Math.sqrt(2 * ke); }
      }
    }
  };
  Cradle.prototype.touching = function (j) { return !this.gone[j] && !this.gone[j + 1] && this.th[j] >= this.th[j + 1] - 1e-5; };
  Cradle.prototype.solve = function () {
    var n = this.n, pass, j, any, w = [];
    for (j = 0; j < n; j++) w[j] = this.hold[j] ? 0 : 1;
    // velocities: sequential impulses, alternating sweep so a hit runs down the row in one pass
    for (pass = 0; pass < 10; pass++) {
      any = false;
      for (var q = 0; q < n - 1; q++) {
        j = pass % 2 ? n - 2 - q : q;
        if (!this.touching(j)) continue;
        var a = this.om[j], b = this.om[j + 1], v = a - b, ws = w[j] + w[j + 1];
        if (v <= 0 || ws === 0) continue;
        var e = ws < 2 ? (v > 0.2 ? 0.75 : 0) : v > 0.04 ? this.e - 0.003 + 0.006 * this.rnd() : 0, P = (1 + e) * v / ws;
        this.om[j] -= P * w[j]; this.om[j + 1] += P * w[j + 1];
        if (e > 0 && v > 0.25) { this.hits++; if (this.onHit) this.onHit(v, j); }
        any = true;
      }
      if (!any) break;
    }
    // positions: no overlap. Held balls push whole chains, free pairs split the difference.
    for (var it = 0; it < 4; it++) {
      for (j = 0; j < n - 1; j++) {
        if (this.gone[j] || this.gone[j + 1]) continue;
        var d = this.th[j] - this.th[j + 1], ws2 = w[j] + w[j + 1];
        if (d <= 0 || ws2 === 0) continue;
        this.th[j] -= d * w[j] / ws2; this.th[j + 1] += d * w[j + 1] / ws2;
      }
      for (j = 0; j < n; j++) {
        if (!this.hold[j] || this.gone[j]) continue;
        for (var l = j - 1; l >= 0 && !this.hold[l] && !this.gone[l] && this.th[l] > this.th[l + 1]; l--) this.th[l] = this.th[l + 1];
        for (var r = j + 1; r < n && !this.hold[r] && !this.gone[r] && this.th[r] < this.th[r - 1]; r++) this.th[r] = this.th[r - 1];
      }
    }
  };
  // lift k balls from the left (side=-1) or right (side=+1) to angle a (radians, >0)
  Cradle.prototype.lift = function (side, k, a) {
    for (var i = 0; i < this.n; i++) { this.om[i] = 0; this.th[i] = 0; this.hold[i] = false; }
    for (var j = 0; j < k; j++) {
      var idx = side < 0 ? j : this.n - 1 - j;
      if (!this.gone[idx]) this.th[idx] = side < 0 ? -a : a;
    }
  };
  if (typeof module !== "undefined") module.exports = Cradle; else root.Cradle = Cradle;
})(this);
