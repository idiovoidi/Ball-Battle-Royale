import * as BABYLON from "../babylon";

export interface AnnularSectorOptions {
  inner: number;
  outer: number;
  a0: number;
  a1: number;
  thickness: number;
  steps: number;
}

/**
 * Builds a solid ring tile (annular sector prism) with its pivot at the tile's
 * centroid, so it can tumble convincingly when it falls. Top UVs span the
 * whole tile, so a bordered texture reads as one panel per segment.
 */
export function createAnnularSector(
  name: string,
  scene: BABYLON.Scene,
  { inner, outer, a0, a1, thickness, steps }: AnnularSectorOptions,
): BABYLON.Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const mid = (a0 + a1) / 2;
  const rMid = (inner + outer) / 2;
  const cx = Math.cos(mid) * rMid;
  const cz = Math.sin(mid) * rMid;
  const cy = -thickness / 2;

  const vert = (
    x: number,
    y: number,
    z: number,
    n: [number, number, number],
    u: number,
    v: number,
  ) => {
    positions.push(x - cx, y - cy, z - cz);
    normals.push(...n);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };
  const quad = (a: number, b: number, c: number, d: number) =>
    indices.push(a, b, c, a, c, d);
  const point = (r: number, angle: number) =>
    [Math.cos(angle) * r, Math.sin(angle) * r] as const;

  for (let i = 0; i < steps; i++) {
    const t0 = a0 + ((a1 - a0) * i) / steps;
    const t1 = a0 + ((a1 - a0) * (i + 1)) / steps;
    const u0 = i / steps;
    const u1 = (i + 1) / steps;
    const [ix0, iz0] = point(inner, t0);
    const [ix1, iz1] = point(inner, t1);
    const [ox0, oz0] = point(outer, t0);
    const [ox1, oz1] = point(outer, t1);

    const up: [number, number, number] = [0, 1, 0];
    quad(
      vert(ix0, 0, iz0, up, u0, 0),
      vert(ox0, 0, oz0, up, u0, 1),
      vert(ox1, 0, oz1, up, u1, 1),
      vert(ix1, 0, iz1, up, u1, 0),
    );

    const down: [number, number, number] = [0, -1, 0];
    const y = -thickness;
    quad(
      vert(ix0, y, iz0, down, u0, 0),
      vert(ix1, y, iz1, down, u1, 0),
      vert(ox1, y, oz1, down, u1, 1),
      vert(ox0, y, oz0, down, u0, 1),
    );

    const n0: [number, number, number] = [Math.cos(t0), 0, Math.sin(t0)];
    const n1: [number, number, number] = [Math.cos(t1), 0, Math.sin(t1)];
    quad(
      vert(ox0, 0, oz0, n0, u0, 0),
      vert(ox0, y, oz0, n0, u0, 0.15),
      vert(ox1, y, oz1, n1, u1, 0.15),
      vert(ox1, 0, oz1, n1, u1, 0),
    );

    if (inner > 0) {
      const m0: [number, number, number] = [-n0[0], 0, -n0[2]];
      const m1: [number, number, number] = [-n1[0], 0, -n1[2]];
      quad(
        vert(ix0, 0, iz0, m0, u0, 0),
        vert(ix1, 0, iz1, m1, u1, 0),
        vert(ix1, y, iz1, m1, u1, 0.15),
        vert(ix0, y, iz0, m0, u0, 0.15),
      );
    }
  }

  const capA: [number, number, number] = [Math.sin(a0), 0, -Math.cos(a0)];
  const capB: [number, number, number] = [-Math.sin(a1), 0, Math.cos(a1)];
  const [aix, aiz] = point(inner, a0);
  const [aox, aoz] = point(outer, a0);
  const [bix, biz] = point(inner, a1);
  const [box, boz] = point(outer, a1);
  quad(
    vert(aix, 0, aiz, capA, 0, 0),
    vert(aix, -thickness, aiz, capA, 0, 0.15),
    vert(aox, -thickness, aoz, capA, 1, 0.15),
    vert(aox, 0, aoz, capA, 1, 0),
  );
  quad(
    vert(bix, 0, biz, capB, 0, 0),
    vert(box, 0, boz, capB, 1, 0),
    vert(box, -thickness, boz, capB, 1, 0.15),
    vert(bix, -thickness, biz, capB, 0, 0.15),
  );

  const mesh = new BABYLON.Mesh(name, scene);
  const data = new BABYLON.VertexData();
  data.positions = positions;
  data.normals = normals;
  data.uvs = uvs;
  data.indices = indices;
  data.applyToMesh(mesh);
  mesh.position = new BABYLON.Vector3(cx, cy, cz);
  return mesh;
}
