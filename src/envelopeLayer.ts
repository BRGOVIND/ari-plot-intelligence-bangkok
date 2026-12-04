import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map } from 'maplibre-gl';
import * as THREE from 'three';
import { roadHeightAt, roadPlaneAt, toLngLat, type Multi, type Ring, type XY } from './geo';

const mercator = (p: XY, height: number): [number, number, number] => {
  const m = MercatorCoordinate.fromLngLat(toLngLat(p), height);
  return [m.x, m.y, m.z];
};

function clipConvex(points: XY[], value: (point: XY) => number): XY[] {
  const clipped: XY[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const fa = value(a), fb = value(b);
    if (fa <= 0) clipped.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
      const t = fa / (fa - fb);
      clipped.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return clipped;
}

export class EnvelopeLayer implements CustomLayerInterface {
  id = 'legal-volume';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map?: Map;
  private renderer?: THREE.WebGLRenderer;
  private camera = new THREE.Camera();
  private scene = new THREE.Scene();
  private volume = new THREE.Group();
  private current?: { polygons: Multi; plot: Ring; roadEdges: number[]; roadWidthM: number };
  private visible = true;

  onAdd(map: Map, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    this.map = map;
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
    this.renderer.autoClear = false;
    this.rebuild();
  }

  onRemove(): void {
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
    });
    this.renderer?.dispose();
  }

  setGeometry(polygons: Multi, plot: Ring, roadEdges: number[], roadWidthM: number): void {
    this.current = { polygons, plot, roadEdges, roadWidthM };
    this.rebuild();
  }

  setVisible(value: boolean): void {
    this.visible = value;
    this.map?.triggerRepaint();
  }

  private rebuild(): void {
    if (!this.map || !this.current) return;
    while (this.scene.children.length) {
      const item = this.scene.children[0];
      item.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => material.dispose());
        }
      });
      this.scene.remove(item);
    }
    const { polygons, plot, roadEdges, roadWidthM } = this.current;
    const origin = mercator(plot[0], 0);
    this.volume = new THREE.Group();
    this.volume.position.set(...origin);
    this.scene.add(this.volume);
    const local = (p: XY, h: number): [number, number, number] => {
      const value = mercator(p, h);
      return [value[0] - origin[0], value[1] - origin[1], value[2] - origin[2]];
    };
    const height = (p: XY) => roadHeightAt(p, plot, roadEdges, roadWidthM);
    const plane = (p: XY, index: number) => roadPlaneAt(p, plot, index, roadWidthM);
    const top: number[] = [], sides: number[] = [], lines: number[] = [];
    const tri = (buffer: number[], a: number[], b: number[], c: number[]) => buffer.push(...a, ...b, ...c);
    const edge = (a: number[], b: number[]) => lines.push(...a, ...b);
    for (const polygon of polygons) {
      if (!polygon.length) continue;
      const shape = new THREE.Shape(polygon[0].slice(0, -1).map(p => new THREE.Vector2(p[0] - plot[0][0], p[1] - plot[0][1])));
      for (const hole of polygon.slice(1)) shape.holes.push(new THREE.Path(hole.slice(0, -1).map(p => new THREE.Vector2(p[0] - plot[0][0], p[1] - plot[0][1]))));
      const triangles = new THREE.ShapeGeometry(shape);
      const attr = triangles.getAttribute('position');
      const indices = triangles.getIndex();
      const count = indices ? indices.count : attr.count;
      for (let i = 0; i < count; i += 3) {
        const triangle: XY[] = [];
        for (let j = 0; j < 3; j++) {
          const k = indices ? indices.getX(i + j) : i + j;
          triangle.push([attr.getX(k) + plot[0][0], attr.getY(k) + plot[0][1]]);
        }
        for (const road of roadEdges) {
          let cell = triangle;
          for (const other of roadEdges) if (other !== road && cell.length >= 3)
            cell = clipConvex(cell, p => plane(p, road) - plane(p, other) + (other < road ? 1e-7 : 0));
          if (cell.length >= 3) cell = clipConvex(cell, p => -plane(p, road));
          for (let j = 1; j < cell.length - 1; j++)
            tri(top, local(cell[0], plane(cell[0], road)), local(cell[j], plane(cell[j], road)), local(cell[j + 1], plane(cell[j + 1], road)));
        }
      }
      triangles.dispose();
      for (const ring of polygon) for (let i = 0; i < ring.length - 1; i++) {
        const a = ring[i], b = ring[i + 1];
        const fractions = [0, 1];
        const crossing = (va: number, vb: number) => {
          if (va * vb < 0) fractions.push(va / (va - vb));
        };
        for (const road of roadEdges) {
          crossing(plane(a, road), plane(b, road));
          for (const other of roadEdges) if (other > road)
            crossing(plane(a, road) - plane(a, other), plane(b, road) - plane(b, other));
        }
        fractions.sort((x, y) => x - y);
        const at = (t: number): XY => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
        for (let j = 0; j < fractions.length - 1; j++) {
          const p = at(fractions[j]), q = at(fractions[j + 1]);
          const p0 = local(p, 0), q0 = local(q, 0);
          const p1 = local(p, height(p)), q1 = local(q, height(q));
          tri(sides, p0, q0, p1); tri(sides, q0, q1, p1);
          edge(p1, q1); edge(p0, p1);
        }
      }
    }
    const addMesh = (positions: number[], color: number, opacity: number) => {
      if (!positions.length) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
      this.volume.add(mesh);
    };
    addMesh(sides, 0x46c8b6, 0.15);
    addMesh(top, 0x6dd5c6, 0.17);
    if (lines.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
      this.volume.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x27bba7, transparent: true, opacity: 0.9 })));
    }
    this.map.triggerRepaint();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, options: CustomRenderMethodInput): void {
    if (!this.visible || !this.renderer) return;
    this.camera.projectionMatrix.fromArray(options.defaultProjectionData.mainMatrix);
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
  }
}
