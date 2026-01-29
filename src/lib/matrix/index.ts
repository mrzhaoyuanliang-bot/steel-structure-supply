// src/lib/matrix/index.ts（或 loadMatrixModule.ts）

export async function loadMatrixModule(productType: string) {
  switch (productType) {
    case "strip_hot":
      return await import("./strip_hot");
    case "strip_galvanized":
      return await import("./strip_galvanized");

    case "coil_galvanized":
      return await import("./coil_galvanized");
    case "coil_color":
      return await import("./coil_color");

    case "c_steel":
      return await import("./c_steel");
    case "z_steel":
      return await import("./z_steel");

    default:
      return null;
  }
}
