/**
 * Preload script: override fs unlink/rm/rmdir to silently ignore
 * EBUSY and EPERM errors.
 *
 * This allows Plasmo to build even when cache files (data.mdb, lock.mdb)
 * are locked by a previous process that wasn't properly terminated.
 */
const fs = require("fs");

function shouldIgnore(err) {
  return err && (err.code === "EBUSY" || err.code === "EPERM" || err.code === "ENOTEMPTY");
}

// Patch fs.unlink
const origUnlink = fs.unlink;
fs.unlink = function (p, cb) {
  origUnlink.call(fs, p, (err) => {
    if (shouldIgnore(err)) cb(null);
    else cb(err);
  });
};

const origUnlinkSync = fs.unlinkSync;
fs.unlinkSync = function (p) {
  try {
    origUnlinkSync.call(fs, p);
  } catch (err) {
    if (!shouldIgnore(err)) throw err;
  }
};

// Patch fs.rm
if (fs.rm) {
  const origRm = fs.rm;
  fs.rm = function (p, opts, cb) {
    if (typeof opts === "function") {
      cb = opts;
      opts = {};
    }
    origRm.call(fs, p, opts || {}, (err) => {
      if (shouldIgnore(err)) cb(null);
      else cb(err);
    });
  };
}

if (fs.rmSync) {
  const origRmSync = fs.rmSync;
  fs.rmSync = function (p, opts) {
    try {
      origRmSync.call(fs, p, opts || {});
    } catch (err) {
      if (!shouldIgnore(err)) throw err;
    }
  };
}

// Patch fs.rmdir
const origRmdir = fs.rmdir;
fs.rmdir = function (p, opts, cb) {
  if (typeof opts === "function") {
    cb = opts;
    opts = {};
  }
  origRmdir.call(fs, p, opts || {}, (err) => {
    if (shouldIgnore(err)) cb(null);
    else cb(err);
  });
};

const origRmdirSync = fs.rmdirSync;
fs.rmdirSync = function (p, opts) {
  try {
    origRmdirSync.call(fs, p, opts || {});
  } catch (err) {
    if (!shouldIgnore(err)) throw err;
  }
};
