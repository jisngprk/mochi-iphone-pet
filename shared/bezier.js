/* bezier.js — Bernstein Bezier free-form deformation (FFD).
 * Shared by pet/ and character/. Dependency-free, no build step.
 * Pure functions only: no DOM, no WebGL. Works in browser
 * (window.Bezier) and in Node for smoke tests.
 *
 * Used by the WebGL2 renderer (P2): a 4x4 cubic Bezier surface
 * deforms a part's mesh (cheek puff, jaw widen, back-hair S-wave),
 * and a 1D cubic Bezier path bends lashes, brows and lips.
 * General graphics maths (Bernstein polynomials), implemented here
 * in our own code.
 */
(function (global) {
  'use strict';

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Cubic Bernstein basis B0..B3 at t in [0,1].
  function bernstein(t) {
    t = clamp(t, 0, 1);
    var u = 1 - t;
    return [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  }

  // 4x4 Bezier surface: grid is 16 control points {x,y} in row-major
  // order (row = v, col = u). Returns the deformed point at (u,v).
  // Corners return the corner control points exactly (delta 0 at edges
  // when the edge control points sit on the undeformed grid).
  function evalSurface(grid, u, v) {
    var bu = bernstein(u), bv = bernstein(v);
    var x = 0, y = 0;
    for (var j = 0; j < 4; j++) {
      for (var i = 0; i < 4; i++) {
        var w = bu[i] * bv[j];
        var p = grid[j * 4 + i];
        x += w * p.x; y += w * p.y;
      }
    }
    return { x: x, y: y };
  }

  // Build a flat (undeformed) 4x4 control grid for a rect
  // {x, y, w, h}, optionally offsetting individual control points
  // with deltas [{i, dx, dy}] (i = 0..15 row-major).
  function flatGrid(rect, deltas) {
    var grid = [];
    for (var j = 0; j < 4; j++) {
      for (var i = 0; i < 4; i++) {
        grid.push({ x: rect.x + rect.w * i / 3, y: rect.y + rect.h * j / 3 });
      }
    }
    (deltas || []).forEach(function (d) {
      if (d.i >= 0 && d.i < 16) {
        grid[d.i].x += d.dx || 0;
        grid[d.i].y += d.dy || 0;
      }
    });
    return grid;
  }

  // 1D cubic Bezier path: 4 control points, returns point at t.
  function evalCurve(points, t) {
    var b = bernstein(t);
    var x = 0, y = 0;
    for (var i = 0; i < 4; i++) { x += b[i] * points[i].x; y += b[i] * points[i].y; }
    return { x: x, y: y };
  }

  // Deform a mesh-vertex grid (cols x rows over rect) through a
  // surface grid. Returns a flat array of {x,y}, row-major.
  function deformMesh(rect, cols, rows, surfaceGrid) {
    var out = [];
    for (var j = 0; j < rows; j++) {
      for (var i = 0; i < cols; i++) {
        out.push(evalSurface(surfaceGrid,
          cols === 1 ? 0 : i / (cols - 1),
          rows === 1 ? 0 : j / (rows - 1)));
      }
    }
    return out;
  }

  var api = {
    bernstein: bernstein, evalSurface: evalSurface, flatGrid: flatGrid,
    evalCurve: evalCurve, deformMesh: deformMesh
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.Bezier = api;
})(typeof window !== 'undefined' ? window : globalThis);
