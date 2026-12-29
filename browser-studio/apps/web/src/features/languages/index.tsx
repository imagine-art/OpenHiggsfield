import { Button } from '@openhiggsfield/ui';
import { useRef, useState } from 'react';
import { language, chooseLanguage, translatePage } from '../../kit/language.ts';
import { useLive } from '../../kit/live.ts';

export default function Languages() {
  const current = useLive(language);
  const [note, tell] = useState('');
  const [busy,wait] = useState(false);
  const generation = useRef(0);
  return <div className="page page-narrow stack">
    <h1 className="display page-title">Languages</h1>
    <div className="row wrap" translate="no">
      {(['en', 'es', 'ar'] as const).map(code => <Button key={code} aria-pressed={current === code} tone={current === code ? 'lime' : 'soft'}
        onClick={() => { generation.current++; wait(false); chooseLanguage(code); tell(''); }}>{({ en: 'English', es: 'Español', ar: 'العربية' })[code]}</Button>)}
    </div>
    <p className="dim" translate="no">{current === 'es' ? 'Los controles principales se muestran en español. Activa la traducción local del navegador para el resto del texto visible en esta sesión.' : current === 'ar' ? 'عناصر التحكم الرئيسية بالعربية. فعّل الترجمة المحلية في المتصفح لباقي النصوص الظاهرة في هذه الجلسة.' : 'Choose a language for navigation and common controls. Supported browsers can translate additional visible text on this device.'}</p>
    {current !== 'en' && <Button busy={busy} onClick={() => {
      const id = ++generation.current;
      wait(true);
      tell(current==='es'?'Cargando el paquete de idioma…':'جارٍ تحميل حزمة اللغة…');
      void translatePage().then(() => {
        if(generation.current===id)tell(current==='es'?'Traducción local activada.':'تم تفعيل الترجمة المحلية.');
      }).catch(() => {
        if(generation.current===id)tell(current==='es'?'Traducción local no disponible. Se mantienen los controles en español.':'الترجمة المحلية غير متاحة. عناصر التحكم الأساسية متاحة بالعربية.');
      }).finally(()=>{if(generation.current===id)wait(false)});
    }} translate="no">{current === 'es' ? 'Traducir el texto visible en este dispositivo' : 'ترجمة النصوص الظاهرة على هذا الجهاز'}</Button>}
    <p role="status" translate="no">{note}</p>
  </div>;
}
