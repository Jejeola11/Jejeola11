(() => {
  'use strict';

  // GIF delays are stored in hundredths of a second. Leave the encoded image
  // data, color tables, disposal, transparency, and repeat settings intact.
  function retime(bytes, durationMs) {
    const invalid = () => { throw new Error('The animation could not be read.'); };
    if (bytes.length < 14 || !/^GIF8[79]a$/.test(String.fromCharCode(...bytes.subarray(0, 6)))) invalid();

    let offset = 13;
    const skip = length => {
      offset += length;
      if (offset > bytes.length) invalid();
    };
    const skipTable = flags => {
      if (flags & 128) skip(3 * (2 << (flags & 7)));
    };
    const skipBlocks = () => {
      while (offset < bytes.length) {
        const size = bytes[offset++];
        if (!size) return;
        skip(size);
      }
      invalid();
    };

    skipTable(bytes[10]);
    const frames = [];
    let delayOffset = null, complete = false;
    while (offset < bytes.length) {
      const start = offset;
      const marker = bytes[offset++];
      if (marker === 0x3b) { complete = true; break; }
      if (marker === 0x21) {
        const label = bytes[offset++];
        if (label === 0xf9) {
          if (bytes[offset] !== 4 || bytes[offset + 5] !== 0) invalid();
          delayOffset = offset + 2;
          skip(6);
        } else {
          skipBlocks();
          if (label === 0x01) delayOffset = null;
        }
      } else if (marker === 0x2c) {
        frames.push({ start, delayOffset });
        delayOffset = null;
        const flags = bytes[offset + 8];
        skip(9);
        skipTable(flags);
        skip(1);
        skipBlocks();
      } else invalid();
    }
    if (!complete || frames.length < 2) throw new Error('The result contains no animation to extend.');

    const total = Math.round(durationMs / 10);
    const delay = Math.floor(total / frames.length);
    if (delay < 2 || Math.ceil(total / frames.length) > 65535) invalid();

    const copy = bytes.slice(), parts = [];
    let cursor = 0;
    copy[4] = 57; // GIF89a supports graphic control extensions.
    frames.forEach(({start, delayOffset}, index) => {
      const ticks = delay + Number(index < total % frames.length);
      if (delayOffset === null) {
        parts.push(copy.subarray(cursor,start), Uint8Array.of(0x21,0xf9,4,0,ticks & 255,ticks >> 8,0,0));
        cursor = start;
      } else {
        copy[delayOffset] = ticks & 255;
        copy[delayOffset + 1] = ticks >> 8;
      }
    });
    parts.push(copy.subarray(cursor));
    return new Blob(parts,{type:'image/gif'});
  }

  window.retimeFuseGif = retime;
})();
