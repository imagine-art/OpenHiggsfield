import { AspectRatioPill } from '../../vendor/marketing-open-higgsfield/AspectRatioPill.tsx';
import '../../vendor/marketing-open-higgsfield/studio.css';

const labels = {aspectRatio:'Aspect ratio',portrait:'Tall',landscape:'Wide',auto:'Automatic',custom:'Custom size'};

export function AspectPill({values,value,onChange}:{values:string[];value:string;onChange:(ratio:string)=>void}) {
  const ratios = Array.from(new Set(values),(ratio):[string,string]=>[ratio,ratio]);
  if (!ratios.length) return null;
  return <AspectRatioPill ratios={ratios} value={value} onChange={onChange} labels={labels}/>;
}
