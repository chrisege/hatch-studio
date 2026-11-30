declare module 'pathkit-wasm' {
  type Rect = { fLeft: number; fTop: number; fRight: number; fBottom: number }
  export type Path = {
    delete(): void
    setFillType(type: object): void
    computeTightBounds(): Rect
    toSVGString(): string
    transform(...matrix: number[]): Path
  }
  export type PathKit = {
    FillType: { EVENODD: object }
    PathOp: Record<'UNION' | 'DIFFERENCE' | 'REVERSE_DIFFERENCE' | 'INTERSECT' | 'XOR', object>
    FromSVGString(data: string): Path | null
    MakeFromOp(left: Path, right: Path, operation: object): Path | null
  }
  export default function PathKitInit(options: { locateFile?: (file: string) => string; wasmBinary?: ArrayBuffer }): Promise<PathKit>
}
