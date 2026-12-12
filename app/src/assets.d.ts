/** A PNG imported by a component: Metro gives the asset's id, which an Image takes as its source. */
declare module '*.png' {
  const id: number;
  export default id;
}
