import React from 'react';
import { WorkspaceProvider } from '../../contexts/WorkspaceContext';
import { AppLayout } from './AppLayout';

export const WorkspaceShell: React.FC = () => (
  <WorkspaceProvider>
    <AppLayout />
  </WorkspaceProvider>
);

export default WorkspaceShell;
