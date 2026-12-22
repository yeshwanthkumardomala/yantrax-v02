/* YantraX firmware flasher — STK500v1 (the Arduino Uno / Optiboot bootloader) over Web Serial.
   Used by js/hardware.js; no page should call this directly.

   YXSTK.parseHex(text)               -> Uint8Array (program bytes, padded with 0xFF)
   YXSTK.flash(io, bytes, onProgress) -> Promise<{ signature, pages }>
     io = { write(Uint8Array), read(n, timeoutMs) -> Promise<Uint8Array>, flush(), reset() }
     onProgress({ stage: 'sync'|'write'|'verify'|'done', done, total }) */
(function () {
  var OK = 0x10, INSYNC = 0x14, EOP = 0x20;
  var CHIPS = {
    '1e950f': { name: 'ATmega328P', page: 128, flash: 32768 - 512 },
    '1e9514': { name: 'ATmega328',  page: 128, flash: 32768 - 512 },
    '1e9406': { name: 'ATmega168',  page: 128, flash: 16384 - 2048 }
  };

  function parseHex(text) {
    var mem = [], max = 0, base = 0;
    var lines = String(text).split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].trim();
      if (!l) continue;
      if (l[0] !== ':') throw new Error('Not an Intel HEX file (line ' + (i + 1) + ')');
      var b = [];
      for (var k = 1; k < l.length; k += 2) b.push(parseInt(l.substr(k, 2), 16));
      var len = b[0], addr = (b[1] << 8) | b[2], type = b[3], sum = 0;
      for (var s = 0; s < b.length; s++) sum = (sum + b[s]) & 0xff;
      if (sum !== 0 || b.length !== len + 5) throw new Error('Bad checksum on line ' + (i + 1));
      if (type === 0) {
        for (var j = 0; j < len; j++) { mem[base + addr + j] = b[4 + j]; }
        max = Math.max(max, base + addr + len);
      } else if (type === 1) break;
      else if (type === 2) base = ((b[4] << 8) | b[5]) << 4;
      else if (type === 4) base = ((b[4] << 8) | b[5]) << 16;
    }
    var out = new Uint8Array(max);
    for (var a = 0; a < max; a++) out[a] = mem[a] === undefined ? 0xff : mem[a];
    return out;
  }

  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var hex = function (a) { return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); };

  async function cmd(io, bytes, replyLen, timeout) {
    await io.write(new Uint8Array(bytes));
    var r = await io.read(replyLen + 2, timeout || 1000);
    if (r[0] !== INSYNC || r[r.length - 1] !== OK) throw new Error('Board stopped answering (got ' + hex(r) + ')');
    return r.subarray(1, r.length - 1);
  }

  async function sync(io) {
    for (var attempt = 0; attempt < 3; attempt++) {
      await io.reset();                       // DTR pulse -> bootloader runs for ~1 s
      for (var i = 0; i < 12; i++) {
        io.flush();
        await io.write(new Uint8Array([0x30, EOP]));
        try {
          var r = await io.read(2, 120);
          if (r[0] === INSYNC && r[1] === OK) {
            io.flush();
            await cmd(io, [0x30, EOP], 0, 300);  // confirm twice
            await cmd(io, [0x30, EOP], 0, 300);
            return true;
          }
        } catch (e) { /* keep knocking */ }
      }
    }
    return false;
  }

  async function flash(io, bytes, onProgress) {
    var prog = onProgress || function () {};
    prog({ stage: 'sync', done: 0, total: 1 });
    if (!(await sync(io))) throw new Error('No answer from the bootloader. Check the USB cable and that this is an Uno.');

    var sig = hex(await cmd(io, [0x75, EOP], 3));
    var chip = CHIPS[sig];
    if (!chip) throw new Error('Unexpected chip (signature ' + sig + '). This flasher supports the Arduino Uno.');
    if (bytes.length > chip.flash) throw new Error('Firmware is too big for ' + chip.name);

    await cmd(io, [0x50, EOP], 0);           // enter programming mode
    var P = chip.page, pages = Math.ceil(bytes.length / P);
    var page = function (n) {
      var buf = new Uint8Array(P).fill(0xff);
      buf.set(bytes.subarray(n * P, Math.min(bytes.length, (n + 1) * P)));
      return buf;
    };
    var load = function (n) { var w = (n * P) >> 1; return cmd(io, [0x55, w & 0xff, (w >> 8) & 0xff, EOP], 0); };

    for (var n = 0; n < pages; n++) {
      await load(n);
      var pkt = new Uint8Array(4 + P + 1);
      pkt.set([0x64, (P >> 8) & 0xff, P & 0xff, 0x46]);
      pkt.set(page(n), 4);
      pkt[4 + P] = EOP;
      await cmd(io, pkt, 0, 1500);
      prog({ stage: 'write', done: n + 1, total: pages });
    }
    for (var v = 0; v < pages; v++) {
      await load(v);
      var got = await cmd(io, [0x74, (P >> 8) & 0xff, P & 0xff, 0x46, EOP], P, 1500);
      var want = page(v);
      for (var k = 0; k < P; k++) {
        if (got[k] !== want[k]) throw new Error('Verify failed at byte ' + (v * P + k) + '. Try again.');
      }
      prog({ stage: 'verify', done: v + 1, total: pages });
    }
    await cmd(io, [0x51, EOP], 0);           // leave programming mode -> sketch starts
    prog({ stage: 'done', done: pages, total: pages });
    return { signature: sig, chip: chip.name, pages: pages };
  }

  window.YXSTK = { parseHex: parseHex, flash: flash, wait: wait };
})();
