// The two-sided Student t tail is I[x](df/2, 1/2), where x = df/(df+t²).
function betaFraction(x: number, a: number, b: number) {
  const nonzero = (value: number) => Math.abs(value) < 1e-30 ? 1e-30 : value;
  let c = 1;
  let d = 1 / nonzero(1 - (a + b) * x / (a + 1));
  let result = d;
  for (let m = 1; m <= 200; m += 1) {
    const twice = 2 * m;
    for (const term of [m * (b - m) * x / ((a + twice - 1) * (a + twice)),
      -(a + m) * (a + b + m) * x / ((a + twice) * (a + twice + 1))]) {
      d = 1 / nonzero(1 + term * d);
      c = nonzero(1 + term / c);
      result *= d * c;
    }
    if (Math.abs(d * c - 1) < 1e-13) break;
  }
  return result;
}

export function studentTail(t: number, df: number) {
  const a = df / 2;
  const x = df / (df + t * t);
  if (x === 0 || x === 1) return x;
  // B(a+1, 1/2) = a/(a+1/2) · B(a, 1/2).
  const start = df % 2 ? 0.5 : 1;
  let logBeta = Math.log(start === 0.5 ? Math.PI : 2);
  for (let k = start; k < a; k += 1) logBeta += Math.log(k / (k + 0.5));
  const weight = Math.exp(a * Math.log(x) + Math.log1p(-x) / 2 - logBeta);
  return Math.min(1, Math.max(0, x < (a + 1) / (a + 2.5)
    ? weight * betaFraction(x, a, 0.5) / a
    : 1 - 2 * weight * betaFraction(1 - x, 0.5, a)));
}

const criticalValues = new Map<number, number>();

export function studentCritical95(df: number) {
  const cached = criticalValues.get(df);
  if (cached !== undefined) return cached;
  let low = 0;
  let high = 16;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (studentTail(mid, df) > 0.05) low = mid;
    else high = mid;
  }
  const critical = (low + high) / 2;
  criticalValues.set(df, critical);
  return critical;
}

export function mean(values: readonly number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function bartlettMeat(scores: ReadonlyMap<number, number>, bandwidth: number) {
  let meat = 0;
  for (const [ordinal, score] of scores) {
    meat += score ** 2;
    for (let lag = 1; lag <= bandwidth; lag += 1) {
      meat += 2 * (1 - lag / (bandwidth + 1)) * score * (scores.get(ordinal - lag) ?? 0);
    }
  }
  return Math.max(0, meat);
}
