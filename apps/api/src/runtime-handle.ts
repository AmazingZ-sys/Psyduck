declare const runtimeBrand: unique symbol;

export type ApiRuntimeHandle = {
  readonly [runtimeBrand]: "ApiRuntime";
};
