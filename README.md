# RoboViz — Denavit-Hartenberg Robotics Visualizer

RoboViz is a web-based educational tool for designing, visualizing, and analyzing robotic manipulators using the standard Denavit-Hartenberg (DH) convention. It provides an interactive environment for students, educators, and hobbyists to understand robot kinematics, verify lab assignments, and export models to MATLAB.

Built with **Vite**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Zustand**, and **Three.js**.

## Features

- **DH Parameter Editor**: Interactively add, reorder, and configure `a` (length), `α` (twist), `d₀` (offset), and `θ₀` (angle offset) for each link, switch joint types (Revolute / Prismatic / Fixed), and highlight links directly in 3D as you edit them.
- **Real-Time Persistent 3D Visualization**: Inspect your robot model in an interactive 3D CAD viewport with Z-up coordinate frames, camera presets (`ISO`, `TOP`, `FRONT`, `SIDE`), live end-effector trajectory trail, and a telemetry HUD.
- **Forward Kinematics**: Control variable joints (`θ` for revolute, `d` for prismatic) in real time and observe end-effector position and orientation (ZYX Euler angles).
- **Inverse Kinematics (IK)**: Set a target 3D coordinate in the base frame and solve joint configurations using either **Damped Least Squares (Jacobian)** or **Cyclic Coordinate Descent (CCD)** with smooth pose animation.
- **Workspace Configuration**: Define operational min/max limits for each variable joint to constrain both manual sliders and IK solutions.
- **Kinematic Analysis & Matrices**: View automatically generated tables for kinematic pairs, mechanism links, cumulative Euler angles, and both **Symbolic** and **Numeric** transformation matrices (`Aᵢ`, `T₀→ₙ`).
- **MATLAB Code Generator**: Export ready-to-run Peter Corke Robotics Toolbox (`SerialLink`) scripts with optional `robot.base` transform and interactive MATLAB GUI sliders.
- **Projects & Import/Export**: Manage multiple saved robots locally, export/import JSON projects, and stay compatible with CSV DH tables (including Excel export).
- **Responsive & Multi-language**: Desktop and mobile layouts, Dark / Light studio themes, and English / Russian interface.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (version 20.x or later)
- npm

### Installation & Running

```bash
npm install
npm run dev      # start dev server at http://localhost:5173
npm test         # run Vitest unit tests
npm run build    # typecheck and build static bundle to ./dist
```
