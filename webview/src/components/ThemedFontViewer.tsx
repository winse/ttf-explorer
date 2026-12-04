import React from 'react';
import { ThemedShell } from '@winse/data-viewer/shell';

export const ThemedFontViewer: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThemedShell>{children}</ThemedShell>
);
