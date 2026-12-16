import type { BaseOrientation, DHLink, RobotProject, WorkspaceLimits } from '@/types/robot';

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function exportProjectToJSON(project: RobotProject): string {
  return JSON.stringify(
    {
      schema: 'roboviz-project-v2',
      name: project.name,
      baseOrientation: project.baseOrientation,
      workspaceLimits: project.workspaceLimits,
      links: project.links,
    },
    null,
    2,
  );
}

export function parseProjectFromJSON(text: string): {
  name: string;
  links: DHLink[];
  baseOrientation: BaseOrientation;
  workspaceLimits: WorkspaceLimits;
} {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.links)) {
    throw new Error('Invalid RoboViz JSON format: missing links array.');
  }

  const links: DHLink[] = data.links.map((item: Partial<DHLink>) => ({
    id: item.id || createId(),
    a: Number(item.a) || 0,
    alpha: Number(item.alpha) || 0,
    dOffset: Number(item.dOffset) || 0,
    d: Number(item.d) || 0,
    dIsVariable: Boolean(item.dIsVariable),
    thetaOffset: Number(item.thetaOffset) || 0,
    theta: Number(item.theta) || 0,
    thetaIsFixed: Boolean(item.thetaIsFixed),
  }));

  const baseOrientation: BaseOrientation = {
    x: Number(data.baseOrientation?.x) || 0,
    y: Number(data.baseOrientation?.y) || 0,
    z: Number(data.baseOrientation?.z) || 0,
  };

  const workspaceLimits: WorkspaceLimits = {};
  if (data.workspaceLimits && typeof data.workspaceLimits === 'object') {
    for (const [k, v] of Object.entries(data.workspaceLimits)) {
      const idx = Number(k);
      const val = v as { min?: unknown; max?: unknown };
      if (!Number.isNaN(idx) && val && typeof val === 'object') {
        workspaceLimits[idx] = {
          min: Number(val.min) || 0,
          max: Number(val.max) || 0,
        };
      }
    }
  }

  return {
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Imported Robot',
    links,
    baseOrientation,
    workspaceLimits,
  };
}

/**
 * Exports DH parameters to CSV compatible with RoboViz v1 (includes orientation row)
 * or Excel-only table (without orientation row).
 */
export function exportLinksToCSV(
  links: DHLink[],
  baseOrientation: BaseOrientation,
  includeOrientationRow = true,
): string {
  let variableCounter = 1;
  const lines: string[] = ['a,alpha,d,theta'];

  if (includeOrientationRow) {
    lines.push(`0,${baseOrientation.x},${baseOrientation.y},${baseOrientation.z}`);
  }

  for (const param of links) {
    const alphaVal = `${param.alpha}*(pi/180)`;

    let dVal: string | number;
    if (param.dIsVariable) {
      dVal = `q_${variableCounter}+${param.dOffset}`;
      variableCounter++;
    } else {
      dVal = param.dOffset;
    }

    let thetaVal: string | number;
    if (!param.thetaIsFixed) {
      thetaVal = `q_${variableCounter}+${param.thetaOffset}*(pi/180)`;
      variableCounter++;
    } else {
      thetaVal = `${param.theta + param.thetaOffset}*(pi/180)`;
    }

    lines.push([param.a, alphaVal, dVal, thetaVal].join(','));
  }

  return lines.join('\n');
}

/**
 * Parses RoboViz v1/v2 CSV format.
 */
export function parseLinksFromCSV(text: string): {
  links: DHLink[];
  baseOrientation: BaseOrientation;
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '');

  if (lines.length < 2) {
    throw new Error('Invalid CSV format: too few lines.');
  }

  const baseOrientation: BaseOrientation = { x: 0, y: 0, z: 0 };
  const secondParts = lines[1].split(',');
  let startIndex = 1;

  // Detect orientation row (v1 format: "0,x,y,z" without pi/180 or q_)
  if (
    secondParts.length === 4 &&
    !secondParts[1].includes('pi') &&
    !secondParts[2].includes('q_') &&
    !secondParts[3].includes('q_') &&
    !secondParts[3].includes('pi')
  ) {
    baseOrientation.x = parseFloat(secondParts[1]) || 0;
    baseOrientation.y = parseFloat(secondParts[2]) || 0;
    baseOrientation.z = parseFloat(secondParts[3]) || 0;
    startIndex = 2;
  }

  const links: DHLink[] = [];
  let variableCounter = 1;

  for (let i = startIndex; i < lines.length; i++) {
    const parts = lines[i].split(',');
    if (parts.length !== 4) continue;
    const [aStr, alphaStr, dStr, thetaStr] = parts;

    const link: DHLink = {
      id: createId(),
      a: parseFloat(aStr) || 0,
      alpha: parseFloat(alphaStr.replace(/\*\(pi\/180\)/, '')) || 0,
      dOffset: 0,
      d: 0,
      dIsVariable: false,
      thetaOffset: 0,
      theta: 0,
      thetaIsFixed: false,
    };

    if (dStr.includes(`q_${variableCounter}`)) {
      link.dIsVariable = true;
      const dParts = dStr.replace(`q_${variableCounter}`, '0').split('+');
      if (dParts.length > 1) {
        link.dOffset = parseFloat(dParts[1]) || 0;
      }
      variableCounter++;
    } else {
      link.dIsVariable = false;
      link.dOffset = parseFloat(dStr) || 0;
    }

    if (thetaStr.includes(`q_${variableCounter}`)) {
      link.thetaIsFixed = false;
      const thetaParts = thetaStr.replace(`q_${variableCounter}`, '0').split('+');
      if (thetaParts.length > 1) {
        link.thetaOffset = parseFloat(thetaParts[1].replace(/\*\(pi\/180\)/, '')) || 0;
      }
      variableCounter++;
    } else {
      link.thetaIsFixed = true;
      link.thetaOffset = parseFloat(thetaStr.replace(/\*\(pi\/180\)/, '')) || 0;
    }

    links.push(link);
  }

  return { links, baseOrientation };
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
