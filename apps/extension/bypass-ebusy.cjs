/**
 * Preload script: override fs unlink/rm to silently ignore EBUSY errors.
 *
 * This allows Plasmo to build even when cache files (data.mdb, lock.mdb)
 * are locked by a previous process that wasn't properly terminated.
 */
const fs = require("fs");

const origUnlink = fs.unlink;
const origUnlinkSync = fs.unlinkSync;
const origRm = fs.rm;
const origRmSync = fs.rmSync;

fs.unlink = function (p, cb) {
  origUnlink.call(fs, p, (err) => {
    if (err && err.code === "EBUSY") cb(null);
    else cb(err);
  });
};

fs.unlinkSync = function (p) {
  try {
    origUnlinkSync.call(fs, p);
  } catch (err) {
    if (err.code !== "EBUSY") throw err;
  }
};

if (origRm) {
  fs.rm = function (p, opts, cb) {
    if (typeof opts === "function") {
      cb = opts;
      opts = {};
    }
    origRm.call(fs, p, opts || {}, (err) => {
      if (err && err.code === "EBUSY") cb(null);
      else cb(err);
    });
  };
}

if (origRmSync) {
  fs.rmSync = function (p, opts) {
    try {
      origRmSync.call(fs, p, opts || {});
    } catch (err) {
      if (err.code !== "EBUSY") throw err;
    }
  };
}

console.log("[bypass-ebusy] fs.unlink/rm patched to ignore EBUSY errors");
