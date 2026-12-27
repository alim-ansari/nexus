interface AndroidBridge {
  call(id: string, method: string, params: string): void;
  result(id: string): string | null;
}
const bridge = (
  globalThis as typeof globalThis & { NexusAndroid?: AndroidBridge }
).NexusAndroid;
export const android = !!bridge;
export async function mobile<T>(
  method: string,
  params: Record<string, unknown>,
) {
  if (!bridge) throw Error("Android is unavailable.");
  const id = crypto.randomUUID();
  bridge.call(id, method, JSON.stringify(params));
  for (;;) {
    const result = bridge.result(id);
    if (result) {
      const { value, error } = JSON.parse(result);
      if (error) throw Error(error);
      return value as T;
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
}
