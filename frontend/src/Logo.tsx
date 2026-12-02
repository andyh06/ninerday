// NinerDay mark: an "ND" ligature. The N's right stem doubles as the stem
// of the D, so the two letters read as one shape. Drawn on a 32-unit grid;
// colour comes from `currentColor`.
export const logoPath="M5.5 7h4.4l6.1 10.6V7h1.5a9 9 0 0 1 0 18H16.1L9.9 14.4V25H5.5zM20.4 11.6v8.8h-.9a4.4 4.4 0 0 0 0-8.8z";
export function LogoMark({size=22}:{size?:number}){
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <path fill="currentColor" fillRule="evenodd" d={logoPath}/>
  </svg>;
}
