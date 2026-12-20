export function validate(r) {
  if (
    r?.schema !== 1 ||
    r.count !== 256 ||
    r.task !== "Isaac-Velocity-Flat-Anymal-C-v0" ||
    r.camera !== "fixed-overhead" ||
    typeof r.gpu !== "string" ||
    !/RTX.*6000/.test(r.gpu) ||
    !Number.isSafeInteger(r.seed) ||
    !Number.isInteger(r.iterations) ||
    r.iterations < 1 ||
    !Number.isFinite(r.runtime) ||
    r.runtime <= 0 ||
    !Number.isFinite(r.dt) ||
    r.dt <= 0 ||
    r.dt > 1 ||
    ![r.videoHash, r.policyHash, r.trainerHash].every(
      (h) => typeof h === "string" && /^[a-f0-9]{64}$/.test(h),
    ) ||
    !Array.isArray(r.samples) ||
    r.samples.length !== r.iterations * 24 ||
    !r.samples.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 2 &&
        Number.isFinite(row[0]) &&
        Number.isInteger(row[1]) &&
        row[1] >= 0 &&
        row[1] <= 256,
    )
  )
    throw Error("Incomplete or incompatible 256-robot recording.");
  return r;
}
