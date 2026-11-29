export function Spacer({ size, horizontal }: { size: number; horizontal?: boolean }) {
  return <div style={horizontal ? { width: size } : { height: size }} />;
}