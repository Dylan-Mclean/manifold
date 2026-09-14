import { useStore } from '../../core/store';
import type { AngleMode, TabState } from '../../core/types';
import { usePlotRef } from '../shell/PlotContext';
import { Button, Collapsible, Field, NumberField, Row, SegmentedControl, Toggle } from '../ui/controls';

/* Used only when the plot has not been measured yet — the first render after a
 * project loads, before the canvas has laid out. Any value keeps the button
 * from doing nothing at all; the next click gets the real one. */
const FALLBACK_ASPECT = 0.625;

/* What sin(x) means in this tab.
 *
 * Switching units re-expresses the work; it must not change it. A polar curve
 * swept over 0…2π is the same curve swept over 0…360, so the range is converted
 * with the setting — otherwise flipping to degrees leaves a cardioid drawn as a
 * six-degree sliver and it looks as though the toggle broke something.
 *
 * Function ranges are left alone on purpose. The x axis of y = sin(x) is a
 * viewport, and rescaling somebody's viewport because they changed units is
 * more startling than the mismatch it would fix — the axis is right there and
 * can be zoomed. The polar sweep has no such visible handle.
 */
function AngleControls({ tab }: { tab: TabState }) {
  const patchActive = useStore((s) => s.patchActive);
  const commit = useStore((s) => s.commit);

  const setMode = (angleMode: AngleMode) => {
    if (angleMode === tab.angleMode) return;
    commit();
    const factor = angleMode === 'deg' ? 180 / Math.PI : Math.PI / 180;
    patchActive({
      angleMode,
      expressions: tab.expressions.map((e) =>
        e.kind === 'polar' ? { ...e, tMin: e.tMin * factor, tMax: e.tMax * factor } : e,
      ),
    });
  };

  return (
    <>
      <div data-testid="angle-mode">
        <Field label="Angles" hint="Applies to sin, cos and tan in this tab's expressions, and to the polar sweep.">
          <SegmentedControl
            size="sm"
            value={tab.angleMode}
            onChange={setMode}
            options={[
              { value: 'rad' as const, label: 'Radians', title: 'sin(π/2) = 1' },
              { value: 'deg' as const, label: 'Degrees', title: 'sin(90) = 1' },
            ]}
          />
        </Field>
      </div>
      <div data-testid="angle-ticks">
        <Toggle
          label={tab.angleMode === 'deg' ? 'Mark x in degrees' : 'Mark x in multiples of π'}
          checked={tab.angleTicks}
          onChange={(angleTicks) => patchActive({ angleTicks })}
        />
      </div>
    </>
  );
}

/** Viewport and grid controls, shared by every mode that draws on the 2D plot. */
export function ViewPanel({ tab, showAxesOptions = true }: { tab: TabState; showAxesOptions?: boolean }) {
  const setViewport = useStore((s) => s.setViewport);
  const patchActive = useStore((s) => s.patchActive);
  const resetViewport = useStore((s) => s.resetViewport);
  const squareViewport = useStore((s) => s.squareViewport);
  const plotRef = usePlotRef();
  const v = tab.viewport;

  return (
    <Collapsible title="View" defaultOpen={false}>
      <Row>
        <div className="flex-1">
          <span className="field-label">x min</span>
          <NumberField value={v.xMin} step={1} onChange={(xMin) => setViewport({ ...v, xMin })} />
        </div>
        <div className="flex-1">
          <span className="field-label">x max</span>
          <NumberField value={v.xMax} step={1} onChange={(xMax) => setViewport({ ...v, xMax })} />
        </div>
      </Row>
      <Row>
        <div className="flex-1">
          <span className="field-label">y min</span>
          <NumberField value={v.yMin} step={1} onChange={(yMin) => setViewport({ ...v, yMin })} />
        </div>
        <div className="flex-1">
          <span className="field-label">y max</span>
          <NumberField value={v.yMax} step={1} onChange={(yMax) => setViewport({ ...v, yMax })} />
        </div>
      </Row>

      <Row>
        <Button className="flex-1" onClick={resetViewport}>
          Reset
        </Button>
        <Button
          className="flex-1"
          title="Make one unit on x the same length as one unit on y, so circles look circular"
          onClick={() => squareViewport(plotRef.current?.plotAspect?.() ?? FALLBACK_ASPECT)}
        >
          Equal scales
        </Button>
      </Row>

      <AngleControls tab={tab} />

      {showAxesOptions && (
        <>
          <Toggle label="Grid" checked={tab.showGrid} onChange={(showGrid) => patchActive({ showGrid })} />
          <Toggle
            label="Minor grid lines"
            checked={tab.showMinorGrid}
            onChange={(showMinorGrid) => patchActive({ showMinorGrid })}
          />
          <Toggle label="Axes" checked={tab.showAxes} onChange={(showAxes) => patchActive({ showAxes })} />
          <Toggle
            label="Crosshair"
            checked={tab.showCrosshair}
            onChange={(showCrosshair) => patchActive({ showCrosshair })}
          />
        </>
      )}
    </Collapsible>
  );
}
