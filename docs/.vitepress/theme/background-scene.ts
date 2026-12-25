/**
 * The scene behind the pages: workflows. Each one is a small pipeline of its own
 * with a start, building bricks as its steps, sometimes jobs in parallel, and a
 * check mark at the end. Now and then one runs: a shimmer moves along the line,
 * its steps light up one after the other, and once it is through they fade.
 * It is a backdrop, so only a few run at a time and nothing flashes or glares.
 */

/** What SiteBackground.vue tells the scene about the page. */
export interface Stage {
  width: number;
  height: number;
  scroll: number;
  pointer: { x: number; y: number };
  /** The --scene-* tokens of custom.css, as "r, g, b". */
  colors: string[];
  dark: boolean;
}

export interface Scene {
  /** The canvas has a new size or the theme new colors. */
  resize(stage: Stage): void;
  step(seconds: number, stage: Stage): void;
  draw(ctx: CanvasRenderingContext2D, stage: Stage): void;
}

/** Distance between two steps, between parallel jobs and between two rows. */
const STEP = 104;
const JOB = 50;
const ROW = 205;
/** How far the workflows travel per pixel scrolled - below 1 reads as depth. */
const PARALLAX = 0.12;
const RUN_SPEED = 95;
const SHIMMER = 90;
/** One workflow runs per this many pixels of page width. */
const WIDTH_PER_RUN = 480;
/** How long a finished workflow stays lit, and how long it takes to fade. */
const HOLD_SECONDS = 1.2;
const FADE_SECONDS = 2.2;
const FOCUS = 180;

interface Step {
  /** Distance from the start of the workflow, and from its line. */
  x: number;
  y: number;
  color: number;
}

interface Workflow {
  x: number;
  y: number;
  length: number;
  steps: Step[];
  line: Path2D;
  color: number;
  /** How far the current run has come; undefined while there is none. */
  front?: number;
  /** Seconds since the run went through, and since the last one was over. */
  finished: number;
  idle: number;
}

const pick = (count: number) => Math.floor(Math.random() * count);
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (t: number) => clamp(t) * clamp(t) * (3 - 2 * clamp(t));

function createWorkflow(x: number, y: number): Workflow {
  const count = 3 + pick(3);
  const length = (count + 1) * STEP;
  const steps: Step[] = [];
  const line = new Path2D();
  line.moveTo(0, 0);
  line.lineTo(length, 0);
  for (let i = 1; i <= count; i += 1) steps.push({ x: i * STEP, y: 0, color: pick(3) });

  // Most workflows have one or two jobs next to the main line.
  if (Math.random() < 0.7) {
    const jobs = 1 + pick(2);
    const from = pick(count - jobs + 1) * STEP;
    const to = from + (jobs + 1) * STEP;
    const y = Math.random() < 0.5 ? JOB : -JOB;
    const half = STEP / 2;
    line.moveTo(from, 0);
    line.bezierCurveTo(from + half, 0, from + half, y, from + STEP, y);
    line.lineTo(to - STEP, y);
    line.bezierCurveTo(to - half, y, to - half, 0, to, 0);
    for (let i = 1; i <= jobs; i += 1) steps.push({ x: from + i * STEP, y, color: pick(3) });
  }
  return { x, y, length, steps, line, color: pick(3), finished: 0, idle: Math.random() * 10 };
}

export function createScene(): Scene {
  let workflows: Workflow[] = [];
  let period = 0;
  let width = 0;
  let height = 0;
  let nextRun = 0;

  /** The workflow that has been waiting longest gets the next run. */
  function start() {
    const waiting = workflows.filter(({ front }) => front === undefined);
    if (!waiting.length) return;
    const next = waiting.reduce((a, b) => (a.idle > b.idle ? a : b));
    next.front = 0;
    next.finished = 0;
  }

  return {
    resize(stage) {
      if (stage.width === width && stage.height === height) return;
      ({ width, height } = stage);
      const rows = Math.ceil(height / ROW) + 1;
      period = rows * ROW;
      workflows = [];
      for (let row = 0; row < rows; row += 1) {
        // Rows start at different points, some of them left of the page.
        let x = (Math.random() * 3 - 2) * STEP;
        while (x < width - STEP) {
          const workflow = createWorkflow(x, (row + 0.5) * ROW + (Math.random() - 0.5) * 30);
          workflows.push(workflow);
          x += workflow.length + (1.8 + Math.random() * 2) * STEP;
        }
      }
      nextRun = 0;
    },

    step(seconds) {
      for (const workflow of workflows) {
        if (workflow.front === undefined) {
          workflow.idle += seconds;
        } else if (workflow.front < workflow.length + SHIMMER) {
          workflow.front += RUN_SPEED * seconds;
        } else {
          workflow.finished += seconds;
          if (workflow.finished > HOLD_SECONDS + FADE_SECONDS) {
            workflow.front = undefined;
            workflow.idle = 0;
          }
        }
      }
      nextRun -= seconds;
      if (nextRun > 0) return;
      const moving = workflows.filter(({ front, finished }) => front !== undefined && !finished).length;
      if (moving < Math.min(4, Math.ceil(width / WIDTH_PER_RUN))) start();
      nextRun = 0.8 + Math.random() * 1.4;
    },

    draw(ctx, stage) {
      // The pattern repeats downwards, so it never ends however long the page.
      const offset = (stage.scroll * PARALLAX) % period;
      for (const top of [-offset, period - offset]) {
        if (top > height) continue;
        for (const workflow of workflows) {
          ctx.save();
          ctx.translate(workflow.x, top + workflow.y);
          drawWorkflow(ctx, workflow, stage, stage.pointer.x - workflow.x, stage.pointer.y - top - workflow.y);
          ctx.restore();
        }
      }
    }
  };
}

/** Draws a workflow from its start at 0, 0; the pointer is relative to that. */
function drawWorkflow(
  ctx: CanvasRenderingContext2D,
  workflow: Workflow,
  { colors, dark }: Stage,
  pointerX: number,
  pointerY: number
) {
  const { length, line, front, finished } = workflow;
  const color = colors[workflow.color];
  const strength = front === undefined ? 0 : 1 - smooth((finished - HOLD_SECONDS) / FADE_SECONDS);
  // 0 to 1: how lit a point is, by the run that has passed it or the pointer.
  const lit = (x: number, y: number) =>
    Math.max(
      front === undefined ? 0 : smooth((front - x + 20) / 55) * strength,
      clamp(1 - Math.hypot(x - pointerX, y - pointerY) / FOCUS) * 0.5
    );

  ctx.lineWidth = 1.3;
  ctx.strokeStyle = `rgba(${colors[0]}, ${dark ? 0.2 : 0.17})`;
  ctx.stroke(line);

  if (front !== undefined && front > 0) {
    // The part behind the run stays tinted; the shimmer is the brighter end.
    const run = ctx.createLinearGradient(0, 0, front, 0);
    const tint = `rgba(${color}, ${0.3 * strength})`;
    run.addColorStop(0, tint);
    run.addColorStop(clamp(1 - SHIMMER / front), tint);
    run.addColorStop(clamp(1 - 14 / front), `rgba(${color}, ${0.75 * strength})`);
    run.addColorStop(1, `rgba(${color}, 0)`);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = run;
    ctx.stroke(line);
  }

  for (const step of workflow.steps) drawBrick(ctx, step, colors[step.color], lit(step.x, step.y), dark);

  const start = new Path2D();
  start.arc(0, 0, 4.5, 0, Math.PI * 2);
  drawShape(ctx, start, color, lit(0, 0), dark);

  const end = new Path2D();
  end.arc(length, 0, 9, 0, Math.PI * 2);
  const done = lit(length, 0);
  drawShape(ctx, end, color, done, dark);
  ctx.beginPath();
  ctx.moveTo(length - 4, 0.5);
  ctx.lineTo(length - 1, 3.5);
  ctx.lineTo(length + 4, -3);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = `rgba(${color}, ${0.35 + done * 0.5})`;
  ctx.stroke();
}

/** A building brick from the side: a body with two studs. */
function drawBrick(ctx: CanvasRenderingContext2D, { x, y }: Step, color: string, light: number, dark: boolean) {
  const brick = new Path2D();
  brick.roundRect(x - 12, y - 7, 24, 16, 3);
  brick.roundRect(x - 9, y - 11, 7, 4, [1.5, 1.5, 0, 0]);
  brick.roundRect(x + 2, y - 11, 7, 4, [1.5, 1.5, 0, 0]);
  drawShape(ctx, brick, color, light, dark);
}

function drawShape(ctx: CanvasRenderingContext2D, shape: Path2D, color: string, light: number, dark: boolean) {
  // Cut the line out behind the shape first, then tint it.
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  ctx.fill(shape);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(${color}, ${(dark ? 0.08 : 0.06) + light * 0.34})`;
  ctx.fill(shape);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = `rgba(${color}, ${0.22 + light * 0.46})`;
  ctx.stroke(shape);
}
