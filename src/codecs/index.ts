import type { WorkspaceCodec } from '../core';

export const defineWorkspaceCodec = <TInput, TOutput>(
  codec: WorkspaceCodec<TInput, TOutput>
): WorkspaceCodec<TInput, TOutput> => codec;

export type { ZipWorkspaceCodecOptions } from './zip';
export { createZipWorkspaceCodec, zipWorkspaceCodec } from './zip';
