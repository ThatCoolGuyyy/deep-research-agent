export function ensureFinalOutput<T>(result: { finalOutput?: T }, agentName: string): T {
  if (!result.finalOutput) {
    throw new Error(`${agentName} finished without producing a final output.`);
  }
  return result.finalOutput;
}
