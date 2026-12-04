import { Button, ButtonGroup, Card, Slider, Switch, Tag } from '@blueprintjs/core';
import React, { useMemo, useState } from 'react';

export interface WaterfallPreviewProps {
  fontFamilyCss: string;
  variableAxes?: Array<{ tag: string; minValue: number; defaultValue: number; maxValue: number }>;
}

const PRESETS: Record<string, string> = {
  en: 'The quick brown fox jumps over the lazy dog 0123456789',
  zh: '永和九年，岁在癸丑，暮春之初，会于会稽山阴之兰亭。0123456789',
  code: 'const fn = (a !== b && c === d) => a >= b -> c <= d;',
};
const SIZES = [12, 16, 20, 28, 36, 48, 72];
const OT_FEATURES = ['liga', 'calt', 'tnum', 'smcp', 'kern'] as const;

export const WaterfallPreview: React.FC<WaterfallPreviewProps> = ({
  fontFamilyCss,
  variableAxes = [],
}) => {
  const [text, setText] = useState(PRESETS.en);
  const [features, setFeatures] = useState<Record<string, boolean>>({
    liga: true,
    calt: true,
    tnum: false,
    smcp: false,
    kern: true,
  });
  const [axisValues, setAxisValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(variableAxes.map((a) => [a.tag, a.defaultValue])),
  );

  const fontFeatureSettings = useMemo(
    () => OT_FEATURES.map((f) => `"${f}" ${features[f] ? 1 : 0}`).join(', '),
    [features],
  );
  const fontVariationSettings = useMemo(() => {
    if (variableAxes.length === 0) return undefined;
    return variableAxes.map((a) => `"${a.tag}" ${axisValues[a.tag] ?? a.defaultValue}`).join(', ');
  }, [variableAxes, axisValues]);

  return (
    <Card style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <ButtonGroup minimal>
          <Button small onClick={() => setText(PRESETS.en)}>English Pangram</Button>
          <Button small onClick={() => setText(PRESETS.zh)}>中文排印样张</Button>
          <Button small onClick={() => setText(PRESETS.code)}>Coding Ligatures</Button>
        </ButtonGroup>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {OT_FEATURES.map((f) => (
            <Switch
              key={f}
              inline
              label={f}
              checked={features[f]}
              onChange={(e) => setFeatures((prev) => ({ ...prev, [f]: e.currentTarget.checked }))}
            />
          ))}
        </div>
      </div>

      {variableAxes.length > 0 && (
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', padding: '4px 8px' }}>
          {variableAxes.map((axis) => (
            <div key={axis.tag} style={{ minWidth: 160 }}>
              <Tag minimal>{axis.tag}: {axisValues[axis.tag] ?? axis.defaultValue}</Tag>
              <Slider
                min={axis.minValue}
                max={axis.maxValue}
                stepSize={Math.max(1, (axis.maxValue - axis.minValue) / 50)}
                labelStepSize={Math.max(1, axis.maxValue - axis.minValue)}
                value={axisValues[axis.tag] ?? axis.defaultValue}
                onChange={(val) => setAxisValues((prev) => ({ ...prev, [axis.tag]: val }))}
              />
            </div>
          ))}
        </div>
      )}

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        style={{ width: '100%', padding: 8, fontSize: 13 }}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {SIZES.map((sz) => (
          <div key={sz} style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <span style={{ width: 42, fontSize: 11, opacity: 0.65 }}>{sz}px</span>
            <span
              style={{
                fontFamily: fontFamilyCss,
                fontSize: sz,
                fontFeatureSettings,
                fontVariationSettings,
                lineHeight: 1.25,
                wordBreak: 'break-word',
              }}
            >
              {text}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
};
