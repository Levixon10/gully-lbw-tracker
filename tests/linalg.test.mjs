import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve, inverse, matmul, identity, leastSquares } from '../js/math/linalg.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('solve 3x3 system', () => {
  const x = solve([[2, 1, -1], [-3, -1, 2], [-2, 1, 2]], [8, -11, -3]);
  [2, 3, -1].forEach((v, i) => close(x[i], v));
});

test('singular system returns null', () => {
  assert.equal(solve([[1, 2], [2, 4]], [1, 2]), null);
});

test('inverse times matrix is identity', () => {
  const A = [[4, 7, 2], [3, 6, 1], [2, 5, 3]];
  const P = matmul(A, inverse(A));
  const I = identity(3);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) close(P[i][j], I[i][j]);
});

test('least squares fits a line exactly', () => {
  const A = [[1, 0], [1, 1], [1, 2], [1, 3]];
  const b = [1, 3, 5, 7];
  const [c, m] = leastSquares(A, b);
  close(c, 1); close(m, 2);
});

import { cholesky } from '../js/math/linalg.js';
test('cholesky reconstructs the matrix', () => {
  const A = [[4, 12, -16], [12, 37, -43], [-16, -43, 98]];
  const L = cholesky(A);
  const LLt = matmul(L, L.map((_, i) => L.map(r => r[i])));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) close(LLt[i][j], A[i][j]);
});
