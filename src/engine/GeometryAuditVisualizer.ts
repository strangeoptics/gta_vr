import * as THREE from 'three';
import { markAuditSkip } from './GeometryProvenance';
import type { AuditFinding, GeometryAuditReport } from './GeometryAuditor';

export const AUDIT_MARKER_GROUP_NAME = '__geometry_audit_markers__';

export function formatAuditReportMarkdown(report: GeometryAuditReport): string {
  const lines: string[] = [
    `# Geometrie-Audit — PALM CITY '86`,
    `- Geprüfte Meshes: ${report.scannedMeshes} (${report.scannedParts} Bauteile, ${report.scannedTriangles} Dreiecksseiten)`,
    `- Dauer: ${report.durationMs} ms`,
    `- Ergebnis: **${report.findings.length} Findings** (${report.criticalCount} Kritisch, ${report.warningCount} Warnungen)`,
    '',
  ];

  if (report.findings.length === 0) {
    lines.push('Keine Z-Fighting- oder Shadow-Acne-Risiken gefunden.');
    return lines.join('\n');
  }

  lines.push(
    '| ID | Schwere | Typ | Position (X, Y, Z) | Zone | Fläche | Abstand/Dicke | Bauteile | Diagnose |'
  );
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');

  for (let i = 0; i < report.findings.length; i++) {
    const f = report.findings[i];
    const sev = f.severity === 'critical' ? 'KRITISCH' : 'WARNUNG';
    const cat = f.category === 'z-fighting' ? 'Z-Fighting' : 'Shadow-Acne';
    const pos = `(${f.x.toFixed(1)}, ${f.y.toFixed(2)}, ${f.z.toFixed(1)})`;
    const pair = f.partA === f.partB ? f.partA : `${f.partA} ↔ ${f.partB}`;
    lines.push(
      `| ${f.id} | ${sev} | ${cat} | ${pos} | ${f.zone} | ${f.overlapAreaM2.toFixed(2)} m² | ${(f.gapMeters * 1000).toFixed(1)} mm | ${pair} | ${f.summary} |`
    );
  }
  return lines.join('\n');
}

export function logAuditReportToConsole(report: GeometryAuditReport): void {
  console.group(
    `[Geometrie-Audit] ${report.findings.length} Findings (${report.criticalCount} kritisch, ${report.warningCount} Warnungen) in ${report.durationMs} ms`
  );
  if (report.findings.length === 0) {
    console.info('✓ Keine koplanaren Z-Fighting-Flächen oder Shadow-Acne-Verstöße erkannt.');
  } else {
    console.table(
      report.findings.map((f) => ({
        ID: f.id,
        Schwere: f.severity === 'critical' ? 'KRITISCH' : 'WARNUNG',
        Typ: f.category === 'z-fighting' ? 'Z-Fighting' : 'Shadow-Acne',
        Position: `${f.x.toFixed(1)}, ${f.y.toFixed(2)}, ${f.z.toFixed(1)}`,
        Zone: f.zone,
        'Fläche (m²)': f.overlapAreaM2,
        'Abstand (mm)': Number((f.gapMeters * 1000).toFixed(1)),
        Bauteil_A: f.partA,
        Bauteil_B: f.partB,
        Diagnose: f.summary,
      }))
    );
  }
  console.groupEnd();
}

/**
 * Renders zero-light, bloom-safe wireframe boxes + vertical beacon needles in the 3D scene
 * so developers can visually inspect Z-fighting & shadow-acne locations in real time.
 */
export class AuditMarkerVisualizer {
  private readonly group: THREE.Group;
  private readonly criticalMat: THREE.LineBasicMaterial;
  private readonly warningMat: THREE.LineBasicMaterial;
  private readonly unitBoxEdges: THREE.EdgesGeometry;
  private readonly beaconGeo: THREE.BufferGeometry;

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.name = AUDIT_MARKER_GROUP_NAME;
    this.group.visible = false;
    markAuditSkip(this.group);
    scene.add(this.group);

    this.criticalMat = new THREE.LineBasicMaterial({
      color: 0xd9385a,
      depthTest: false,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    this.warningMat = new THREE.LineBasicMaterial({
      color: 0xd99b26,
      depthTest: false,
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });

    const box = new THREE.BoxGeometry(1, 1, 1);
    this.unitBoxEdges = new THREE.EdgesGeometry(box);
    box.dispose();

    this.beaconGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 4.5, 0),
    ]);
  }

  public setFindings(findings: readonly AuditFinding[], visible: boolean): void {
    this.clearChildren();
    for (let i = 0; i < findings.length; i++) {
      const f = findings[i];
      const mat = f.severity === 'critical' ? this.criticalMat : this.warningMat;

      const wire = new THREE.LineSegments(this.unitBoxEdges, mat);
      wire.position.set(f.x, f.y, f.z);
      wire.scale.set(
        Math.min(12, Math.max(0.35, f.extentX)),
        Math.min(6, Math.max(0.35, f.extentY)),
        Math.min(12, Math.max(0.35, f.extentZ))
      );
      wire.renderOrder = 999;
      this.group.add(wire);

      const beacon = new THREE.Line(this.beaconGeo, mat);
      beacon.position.set(f.x, f.y, f.z);
      beacon.renderOrder = 999;
      this.group.add(beacon);
    }
    this.group.visible = visible && findings.length > 0;
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible && this.group.children.length > 0;
  }

  private clearChildren(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[this.group.children.length - 1]);
    }
  }

  public dispose(): void {
    this.clearChildren();
    this.group.removeFromParent();
    this.unitBoxEdges.dispose();
    this.beaconGeo.dispose();
    this.criticalMat.dispose();
    this.warningMat.dispose();
  }
}
