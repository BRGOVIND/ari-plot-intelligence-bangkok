import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map } from 'maplibre-gl';
import * as THREE from 'three';
import { roadHeightAt, toLngLat, type Multi, type Ring, type XY } from './geo';

const mercator = (p: XY, height: number): [number, number, number] => {
  const m = MercatorCoordinate.fromLngLat(toLngLat(p), height);
  return [m.x, m.y, m.z];
};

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
    const top: number[] = [], sides: number[] = [], lines: number[] = [];
    const tri = (buffer: number[], a: number[], b: number[], c: number[]) => buffer.push(...a, ...b, ...c);
    const edge = (a: number[], b: number[]) => lines.push(...a, ...b);
    for (const polygon of polygons) {
      if (!polygon.length) continue;
      const shape = new THREE.Shape(polygon[0].slice(0, -1).map(p => new THREE.Vector2(p[0], p[1])));
      for (const hole of polygon.slice(1)) shape.holes.push(new THREE.Path(hole.slice(0, -1).map(p => new THREE.Vector2(p[0], p[1]))));
      const triangles = new THREE.ShapeGeometry(shape);
      const attr = triangles.getAttribute('position');
      const indices = triangles.getIndex();
      const count = indices ? indices.count : attr.count;
      for (let i = 0; i < count; i += 3) {
        const pts: number[][] = [];
        for (let j = 0; j < 3; j++) {
          const k = indices ? indices.getX(i + j) : i + j;
          const p: XY = [attr.getX(k), attr.getY(k)];
          pts.push(local(p, height(p)));
        }
        tri(top, pts[0], pts[1], pts[2]);
      }
      triangles.dispose();
      for (const ring of polygon) for (let i = 0; i < ring.length - 1; i++) {
        const a0 = local(ring[i], 0), b0 = local(ring[i + 1], 0);
        const a1 = local(ring[i], height(ring[i])), b1 = local(ring[i + 1], height(ring[i + 1]));
        tri(sides, a0, b0, a1); tri(sides, b0, b1, a1);
        edge(a1, b1); edge(a0, a1);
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
