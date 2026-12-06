import { Button, ButtonGroup, Card, Slider, Switch, Tag } from '@blueprintjs/core';
import React, { useEffect, useMemo, useState } from 'react';

export const WATERFALL_PRESETS: Record<string, string> = {
  en: 'The quick brown fox jumps over the lazy dog 0123456789',
  zh: '永和九年，岁在癸丑，暮春之初，会于会稽山阴之兰亭。0123456789',
  code: 'const fn = (a !== b && c === d) => a >= b -> c <= d;',
};

export const DEFAULT_OT_FEATURES: Record<string, boolean> = {
  liga: true,
  calt: true,
  tnum: false,
  smcp: false,
  kern: true,
};

const SIZES = [12, 16, 20, 28, 36, 48, 72];
const OT_FEATURES = ['liga', 'calt', 'tnum', 'smcp', 'kern'] as const;

export interface WaterfallPreviewProps {
  fontFamilyCss: string;
  variableAxes?: Array<{ tag: string; minValue: number; defaultValue: number; maxValue: number }>;
  text?: string;
  features?: Record<string, boolean>;
  axisValues?: Record<string, number>;
  onTextChange?: (nextText: string, label?: string, coalesceKey?: string) => void;
  onFeatureToggle?: (feature: string, enabled: boolean) => void;
  onAxisRelease?: (tag: string, val: number) => void;
}

export const WaterfallPreview: React.FC<WaterfallPreviewProps> = ({
  fontFamilyCss,
  variableAxes = [],
  text: controlledText,
  features: controlledFeatures,
  axisValues: controlledAxes,
  onTextChange,
  onFeatureToggle,
  onAxisRelease,
}) => {
  const [localText, setLocalText] = useState(WATERFALL_PRESETS.en);
  const [draftText, setDraftText] = useState(controlledText ?? WATERFALL_PRESETS.en);
  const [localFeatures, setLocalFeatures] = useState<Record<string, boolean>>(DEFAULT_OT_FEATURES);
  const [draftAxes, setDraftAxes] = useState<Record<string, number>>(() =>
    Object.fromEntries(variableAxes.map((a) => [a.tag, a.defaultValue])),
  );

  useEffect(() => {
    if (controlledText !== undefined) {
      setDraftText(controlledText);
    }
  }, [controlledText]);

  useEffect(() => {
    if (controlledAxes) {
      setDraftAxes(controlledAxes);
    }
  }, [controlledAxes]);

  const committedText = controlledText ?? localText;
  const text = draftText;
  const features = controlledFeatures ?? localFeatures;

  const commitText = (next: string, label = 'Edit sample text') => {
    setDraftText(next);
    if (onTextChange) {
      if (next !== committedText) onTextChange(next, label);
    } else {
      setLocalText(next);
    }
  };

  const toggleFeature = (f: string, checked: boolean) => {
    if (onFeatureToggle) onFeatureToggle(f, checked);
    else setLocalFeatures((prev) => ({ ...prev, [f]: checked }));
  };

  const fontFeatureSettings = useMemo(
    () => OT_FEATURES.map((f) => `"${f}" ${features[f] ? 1 : 0}`).join(', '),
    [features],
  );
  const fontVariationSettings = useMemo(() => {
    if (variableAxes.length === 0) return undefined;
    return variableAxes.map((a) => `"${a.tag}" ${draftAxes[a.tag] ?? a.defaultValue}`).join(', ');
  }, [variableAxes, draftAxes]);

  return (
    <Card style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <ButtonGroup minimal>
          <Button small onClick={() => commitText(WATERFALL_PRESETS.en, 'Preset: English Pangram')}>
            English Pangram
          </Button>
          <Button small onClick={() => commitText(WATERFALL_PRESETS.zh, 'Preset: 中文排印样张')}>
            中文排印样张
          </Button>
          <Button small onClick={() => commitText(WATERFALL_PRESETS.code, 'Preset: Coding Ligatures')}>
            Coding Ligatures
          </Button>
        </ButtonGroup>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {OT_FEATURES.map((f) => (
            <Switch
              key={f}
              inline
              label={f}
              checked={Boolean(features[f])}
              onChange={(e) => toggleFeature(f, e.currentTarget.checked)}
            />
          ))}
        </div>
      </div>

      {variableAxes.length > 0 && (
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', padding: '4px 8px' }}>
          {variableAxes.map((axis) => (
            <div key={axis.tag} style={{ minWidth: 160 }}>
              <Tag minimal>{axis.tag}: {draftAxes[axis.tag] ?? axis.defaultValue}</Tag>
              <Slider
                min={axis.minValue}
                max={axis.maxValue}
                stepSize={Math.max(1, (axis.maxValue - axis.minValue) / 50)}
                labelStepSize={Math.max(1, axis.maxValue - axis.minValue)}
                value={draftAxes[axis.tag] ?? axis.defaultValue}
                onChange={(val) => setDraftAxes((prev) => ({ ...prev, [axis.tag]: val }))}
                onRelease={(val) => onAxisRelease?.(axis.tag, val)}
              />
            </div>
          ))}
        </div>
      )}

      <textarea
        data-waterfall-input="true"
        value={draftText}
        onChange={(e) => setDraftText(e.target.value)}
        onBlur={() => commitText(draftText, 'Edit sample text')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            commitText(draftText, 'Edit sample text');
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setDraftText(committedText);
            e.currentTarget.blur();
          }
        }}
        rows={2}
        style={{
          width: '100%',
          padding: 8,
          fontSize: 13,
          fontFamily: `${fontFamilyCss}, var(--vscode-editor-font-family, sans-serif)`,
        }}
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
