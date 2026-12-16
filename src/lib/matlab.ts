import type { BaseOrientation, DHLink, WorkspaceLimits } from '@/types/robot';
import { getJointLimits, getQIndexForLink } from './kinematics';

export interface MatlabOptions {
  robotName?: string;
  useNonStandardBase: boolean;
  baseAnglesInDegrees: boolean;
  useComplexSliders: boolean;
  labels: {
    controlTitle: string;
    globalPoseTitle: string;
    localPoseTitle: string;
    jointControlTitle: string;
    poseX: string;
    poseY: string;
    poseZ: string;
    poseRoll: string;
    posePitch: string;
    poseYaw: string;
  };
}

export function degToSymbolicRad(deg: number): string {
  if (Math.abs(deg) < 1e-9) return '0';
  if (Math.abs(deg - 90) < 1e-6) return 'pi/2';
  if (Math.abs(deg + 90) < 1e-6) return '-pi/2';
  if (Math.abs(deg - 180) < 1e-6) return 'pi';
  if (Math.abs(deg + 180) < 1e-6) return '-pi';

  const tolerance = 1e-4;
  const fractions: Record<string, number> = {
    '1/6': Math.PI / 6,
    '1/4': Math.PI / 4,
    '1/3': Math.PI / 3,
    '2/3': (2 * Math.PI) / 3,
    '3/4': (3 * Math.PI) / 4,
    '5/6': (5 * Math.PI) / 6,
  };
  const radAbs = Math.abs((deg * Math.PI) / 180);
  for (const [key, value] of Object.entries(fractions)) {
    if (Math.abs(radAbs - value) < tolerance) {
      return `${deg < 0 ? '-' : ''}pi*${key}`;
    }
  }
  const reduced = deg / 180;
  return `pi*${reduced.toFixed(4)}`;
}

export function generateMatlabCode(
  links: DHLink[],
  baseOrientation: BaseOrientation,
  workspaceLimits: WorkspaceLimits,
  options: MatlabOptions,
): string {
  const safeName = (options.robotName || 'RoboViz').replace(/[^a-zA-Z0-9_]/g, '_') || 'RoboViz';
  let code = '';

  if (options.useComplexSliders) {
    code += `function ${safeName}()\n\n`;
  }

  code += 'clear; clc;\n\n';

  if (links.length === 0) {
    code += '% No links defined.\n';
    if (options.useComplexSliders) code += 'end\n';
    return code;
  }

  const linkVars: string[] = [];

  links.forEach((param, index) => {
    const { a, alpha, d, dOffset, dIsVariable, theta, thetaIsFixed, thetaOffset } = param;
    const linkVar = `L${index + 1}`;
    linkVars.push(linkVar);

    const alphaRad = degToSymbolicRad(alpha);
    const linkParams: string[] = [];

    if (dIsVariable) {
      const qIndexD = getQIndexForLink(links, index, 'd');
      const limits = getJointLimits(workspaceLimits, qIndexD, 'd');
      const dLimits = `[${Math.max(0, limits.min)} ${limits.max}]`;
      const thetaRad = degToSymbolicRad(theta + thetaOffset);

      linkParams.push(`'alpha', ${alphaRad}`);
      linkParams.push(`'a', ${a}`);
      linkParams.push(`'theta', ${thetaRad}`);
      linkParams.push(`'offset', ${dOffset}`);
      linkParams.push(`'qlim', ${dLimits}`);
    } else if (!thetaIsFixed) {
      const qIndexTheta = getQIndexForLink(links, index, 'theta');
      const limits = getJointLimits(workspaceLimits, qIndexTheta, 'theta');
      const thetaLimits = `[${degToSymbolicRad(limits.min)} ${degToSymbolicRad(limits.max)}]`;

      linkParams.push(`'alpha', ${alphaRad}`);
      linkParams.push(`'a', ${a}`);
      linkParams.push(`'d', ${dOffset + d}`);

      const offsetRad = degToSymbolicRad(thetaOffset);
      if (offsetRad !== '0') {
        linkParams.push(`'offset', ${offsetRad}`);
      }
      linkParams.push(`'qlim', ${thetaLimits}`);
    } else {
      const thetaRad = degToSymbolicRad(theta + thetaOffset);

      linkParams.push(`'alpha', ${alphaRad}`);
      linkParams.push(`'a', ${a}`);
      linkParams.push(`'d', ${dOffset + d}`);

      if (thetaRad !== '0') {
        linkParams.push(`'theta', ${thetaRad}`);
      }
    }

    code += `${linkVar} = Link([${linkParams.join(', ')}]);\n`;
  });

  code += `\nrobot = SerialLink([${linkVars.join(' ')}], 'name', '${safeName}');\n`;

  if (options.useNonStandardBase) {
    const { x, y, z } = baseOrientation;
    if (x !== 0 || y !== 0 || z !== 0) {
      const wrap = (val: number) =>
        options.baseAnglesInDegrees ? `${val}, 'deg'` : degToSymbolicRad(val);
      const baseTransforms: string[] = [];
      if (x !== 0) baseTransforms.push(`trotx(${wrap(x)})`);
      if (y !== 0) baseTransforms.push(`troty(${wrap(y)})`);
      if (z !== 0) baseTransforms.push(`trotz(${wrap(z)})`);
      if (baseTransforms.length > 0) {
        code += `robot.base = ${baseTransforms.join(' * ')};\n`;
      }
    }
  }

  if (options.useComplexSliders) {
    const L = options.labels;
    code += `
q_initial = zeros(1, robot.n);

figure;
robot.plot(q_initial, 'scale', 0.5);
hold on;
grid on;
view(135, 30);

movable_joint_indices = find(robot.qlim(:, 1) ~= robot.qlim(:, 2));
num_movable_joints = length(movable_joint_indices);
q_current = q_initial;

main_panel = uipanel('Title', '${L.controlTitle}', 'FontSize', 12, ...
                     'BackgroundColor', 'white', ...
                     'Position', [0.02 0.05 0.3 0.9]);

uicontrol(main_panel, 'Style', 'text', 'String', '${L.globalPoseTitle}', 'Units', 'normalized', 'Position', [0.1, 0.93, 0.8, 0.05], 'FontSize', 10, 'FontWeight', 'bold');
pose_text_handles_global.X = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseX}', 'Units', 'normalized', 'Position', [0.1, 0.88, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_global.Y = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseY}', 'Units', 'normalized', 'Position', [0.1, 0.84, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_global.Z = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseZ}', 'Units', 'normalized', 'Position', [0.1, 0.80, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_global.Roll = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseRoll}', 'Units', 'normalized', 'Position', [0.1, 0.76, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_global.Pitch = uicontrol(main_panel, 'Style', 'text', 'String', '${L.posePitch}', 'Units', 'normalized', 'Position', [0.1, 0.72, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_global.Yaw = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseYaw}', 'Units', 'normalized', 'Position', [0.1, 0.68, 0.8, 0.05], 'HorizontalAlignment', 'left');

uicontrol(main_panel, 'Style', 'text', 'String', '${L.localPoseTitle}', 'Units', 'normalized', 'Position', [0.1, 0.62, 0.8, 0.05], 'FontSize', 10, 'FontWeight', 'bold');
pose_text_handles_local.X = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseX}', 'Units', 'normalized', 'Position', [0.1, 0.57, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_local.Y = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseY}', 'Units', 'normalized', 'Position', [0.1, 0.53, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_local.Z = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseZ}', 'Units', 'normalized', 'Position', [0.1, 0.49, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_local.Roll = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseRoll}', 'Units', 'normalized', 'Position', [0.1, 0.45, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_local.Pitch = uicontrol(main_panel, 'Style', 'text', 'String', '${L.posePitch}', 'Units', 'normalized', 'Position', [0.1, 0.41, 0.8, 0.05], 'HorizontalAlignment', 'left');
pose_text_handles_local.Yaw = uicontrol(main_panel, 'Style', 'text', 'String', '${L.poseYaw}', 'Units', 'normalized', 'Position', [0.1, 0.37, 0.8, 0.05], 'HorizontalAlignment', 'left');

uicontrol(main_panel, 'Style', 'text', 'String', '${L.jointControlTitle}', 'Units', 'normalized', 'Position', [0.1, 0.30, 0.8, 0.05], 'FontSize', 10, 'FontWeight', 'bold');
slider_handles = gobjects(1, num_movable_joints);
edit_handles = gobjects(1, num_movable_joints);

for i = 1:num_movable_joints
    joint_index = movable_joint_indices(i);
    link = robot.links(joint_index);
    y_pos = 0.28 - (i * 0.06);

    if link.isrevolute
        min_deg = rad2deg(robot.qlim(joint_index, 1));
        max_deg = rad2deg(robot.qlim(joint_index, 2));
        val_deg = rad2deg(q_initial(joint_index));

        uicontrol(main_panel, 'Style', 'text', 'String', sprintf('q%d (°):', i), ...
                  'Units', 'normalized', 'Position', [0.05, y_pos, 0.15, 0.05], ...
                  'HorizontalAlignment', 'right');
        slider_handles(i) = uicontrol(main_panel, 'Style', 'slider', 'Units', 'normalized', ...
                                'Position', [0.22, y_pos, 0.5, 0.05], ...
                                'Min', min_deg, 'Max', max_deg, 'Value', val_deg, ...
                                'Callback', @update_from_slider);
        edit_handles(i) = uicontrol(main_panel, 'Style', 'edit', ...
                                'String', sprintf('%.2f', val_deg), ...
                                'Units', 'normalized', 'Position', [0.75, y_pos, 0.2, 0.05], ...
                                'Callback', @update_from_edit);
    else
        uicontrol(main_panel, 'Style', 'text', 'String', sprintf('q%d (m):', i), ...
                  'Units', 'normalized', 'Position', [0.05, y_pos, 0.15, 0.05], ...
                  'HorizontalAlignment', 'right');
        slider_handles(i) = uicontrol(main_panel, 'Style', 'slider', 'Units', 'normalized', ...
                                'Position', [0.22, y_pos, 0.5, 0.05], ...
                                'Min', robot.qlim(joint_index, 1), 'Max', robot.qlim(joint_index, 2), ...
                                'Value', q_initial(joint_index), 'Callback', @update_from_slider);
        edit_handles(i) = uicontrol(main_panel, 'Style', 'edit', ...
                                'String', sprintf('%.2f', q_initial(joint_index)), ...
                                'Units', 'normalized', 'Position', [0.75, y_pos, 0.2, 0.05], ...
                                'Callback', @update_from_edit);
    end
end

update_pose_display(q_initial);

    function rpy_deg = get_intuitive_rpy(T)
        rpy_deg = tr2rpy(T, 'deg', 'zyx');
    end

    function update_from_slider(src, ~)
        slider_val = get(src, 'Value');
        idx = find(slider_handles == src);
        if ~isempty(idx)
            set(edit_handles(idx), 'String', sprintf('%.2f', slider_val));
            update_robot_state();
        end
    end

    function update_from_edit(src, ~)
        new_val = str2double(get(src, 'String'));
        idx = find(edit_handles == src);
        if isempty(idx), return; end

        slider = slider_handles(idx);
        min_val = get(slider, 'Min');
        max_val = get(slider, 'Max');

        if isnan(new_val)
            set(src, 'String', sprintf('%.2f', get(slider, 'Value')));
            return;
        end

        new_val = max(min_val, min(max_val, new_val));
        set(src, 'String', sprintf('%.2f', new_val));
        set(slider, 'Value', new_val);
        update_robot_state();
    end

    function update_robot_state()
        q_target = q_current;
        for j = 1:num_movable_joints
            slider_value = get(slider_handles(j), 'Value');
            joint_index = movable_joint_indices(j);
            link = robot.links(joint_index);
            if link.isrevolute
                q_target(joint_index) = deg2rad(slider_value);
            else
                q_target(joint_index) = slider_value;
            end
        end

        trajectory = jtraj(q_current, q_target, linspace(0, 0.2, 10));
        robot.animate(trajectory);
        q_current = q_target;
        update_pose_display(q_current);
        drawnow;
    end

    function update_pose_display(q)
        T_global = robot.fkine(q);
        pos_global = T_global.t;
        rpy_global_deg = get_intuitive_rpy(T_global);

        set(pose_text_handles_global.X,     'String', sprintf('${L.poseX}     %7.3f', pos_global(1)));
        set(pose_text_handles_global.Y,     'String', sprintf('${L.poseY}     %7.3f', pos_global(2)));
        set(pose_text_handles_global.Z,     'String', sprintf('${L.poseZ}     %7.3f', pos_global(3)));
        set(pose_text_handles_global.Roll,  'String', sprintf('${L.poseRoll}  %7.2f°', rpy_global_deg(1)));
        set(pose_text_handles_global.Pitch, 'String', sprintf('${L.posePitch} %7.2f°', rpy_global_deg(2)));
        set(pose_text_handles_global.Yaw,   'String', sprintf('${L.poseYaw}   %7.2f°', rpy_global_deg(3)));

        T_local = inv(robot.base) * T_global;
        pos_local = T_local.t;
        rpy_local_deg = get_intuitive_rpy(T_local);

        set(pose_text_handles_local.X,     'String', sprintf('${L.poseX}     %7.3f', pos_local(1)));
        set(pose_text_handles_local.Y,     'String', sprintf('${L.poseY}     %7.3f', pos_local(2)));
        set(pose_text_handles_local.Z,     'String', sprintf('${L.poseZ}     %7.3f', pos_local(3)));
        set(pose_text_handles_local.Roll,  'String', sprintf('${L.poseRoll}  %7.2f°', rpy_local_deg(1)));
        set(pose_text_handles_local.Pitch, 'String', sprintf('${L.posePitch} %7.2f°', rpy_local_deg(2)));
        set(pose_text_handles_local.Yaw,   'String', sprintf('${L.poseYaw}   %7.2f°', rpy_local_deg(3)));
    end
end
`;
  } else {
    code += `\nq_initial = zeros(1, robot.n);\n`;
    code += `robot.plot(q_initial, 'scale', 0.5);\n`;
    code += `robot.teach; % interactive joint controls\n`;
  }

  return code;
}
