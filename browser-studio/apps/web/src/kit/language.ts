import './language.css';
import { live } from '@openhiggsfield/studio-core';
import { useEffect } from 'react';
import { useLive } from './live.ts';

const labels = {
  'Live Canvas suggests this name when you enter a room. Change or clear it before joining.':['El lienzo en directo propone este nombre al entrar en una sala. Puedes cambiarlo o borrarlo antes de unirte.','تُقترح هذه التسمية عند دخول غرفة. يمكنك تغييرها أو حذفها قبل الانضمام.'],
  'Your films, edits and canvases will appear here.':['Aquí encontrarás tus películas, ediciones y lienzos.','ستظهر أفلامك وتعديلاتك ولوحاتك هنا.'],
  'Start a canvas':['Crear un lienzo','إنشاء لوحة'],
  'Approve collaborators and save versions':['Autorizar colaboradores y guardar versiones','الموافقة على المشاركين وحفظ النسخ'],
  'Start or join a shared graph':['Crear o abrir un lienzo compartido','إنشاء لوحة مشتركة أو الانضمام إليها'],
  'Models and connections':['Modelos y conexiones','النماذج والاتصالات'],
  'Choose an interface language':['Elegir idioma de la interfaz','اختر لغة الواجهة'],
  'This profile stays in this browser. Export projects before clearing site data.':['Este perfil se guarda en este navegador. Exporta los proyectos antes de borrar los datos del sitio.','يُحفظ هذا الملف في المتصفح. صدّر مشاريعك قبل حذف بيانات الموقع.'],
  'Guest':['Invitado','ضيف'],
  'Display name':['Nombre visible','اسم العرض'],
  'Local profile · This browser':['Perfil local · Este navegador','ملف محلي · هذا المتصفح'],
  'Live Canvas':['Lienzo en directo','لوحة مباشرة'],
  'Team rooms':['Salas de equipo','غرف الفريق'],
  'Recent projects':['Proyectos recientes','المشاريع الحديثة'],
  'Work together':['Colaborar','العمل معًا'],
  'Private room':['Sala privada','غرفة خاصة'],
  'Host private room':['Crear sala privada','استضافة غرفة خاصة'],
  'Room code':['Código de sala','رمز الغرفة'],
  'Save version':['Guardar versión','حفظ نسخة'],
  'Open version':['Abrir versión','فتح نسخة'],
  'Allow viewing':['Permitir ver','السماح بالمشاهدة'],
  'Allow editing':['Permitir editar','السماح بالتحرير'],
  'Revoke access':['Revocar acceso','إلغاء الوصول'],
  'Search lessons':['Buscar lecciones','البحث في الدروس'],
  'Search your work':['Buscar en tus obras','البحث في أعمالك'],
  'All topics':['Todos los temas','كل المواضيع'],
  'Clear search':['Borrar búsqueda','مسح البحث'],
  'No matching articles.':['No hay artículos coincidentes.','لا توجد مقالات مطابقة.'],
  'No matching lessons.':['No hay lecciones coincidentes.','لا توجد دروس مطابقة.'],
  'Show all lessons':['Mostrar todas las lecciones','عرض كل الدروس'],
  'Provider usage and limits':['Uso y límites del proveedor','استهلاك المزوّد والحدود'],
  'Model to estimate':['Modelo para calcular','نموذج للتقدير'],
  'Requests to preview':['Solicitudes para calcular','طلبات للمعاينة'],
  'Your price per request in USD':['Precio por solicitud en USD','سعر الطلب بالدولار'],
  'Connect a key':['Conectar una clave','ربط مفتاح'],
  'Test and connect':['Probar y conectar','اختبار وربط'],
  'Set it up':['Configurar','إعداد'],
  'Try it now':['Probar ahora','جرّب الآن'],
  'Your computer':['Tu equipo','جهازك'],
  'Your own key':['Tu propia clave','مفتاحك الخاص'],
  'In this browser':['En este navegador','في هذا المتصفح'],
  Workspace:['Espacio de trabajo','مساحة العمل'], Questions:['Preguntas','الأسئلة'],
  Access:['Acceso','الوصول'], Editing:['Edición','التحرير'], Viewing:['Lectura','المشاهدة'],
  'How would you like to start?':['¿Cómo quieres comenzar?', 'كيف تريد أن تبدأ؟'],
  'Pick the best available model':['Seleccionar el mejor modelo disponible','اختر أفضل نموذج متاح'],
  'Choose a model':['Elegir un modelo','اختر نموذجًا'],
  'Use a provider':['Usar un proveedor','استخدام مزوّد'],
  'Use the cloud':['Usar la nube','استخدام السحابة'],
  'Use my computer':['Usar mi ordenador','استخدام جهازي'],
  'Use browser tools':['Usar el navegador','أدوات المتصفح'],
  'Check models and sizes':['Ver modelos y tamaños','عرض النماذج والأحجام'],
  'Download notebook':['Descargar cuaderno','تنزيل الدفتر'],
  'Open Colab':['Abrir Colab','فتح Colab'],
  'Import result':['Importar resultado','استيراد النتيجة'],
  'Connect a provider':['Conectar un proveedor','ربط مزوّد'],
  'Find results':['Ver resultados','عرض النتائج'],
  'Help center':['Centro de ayuda','مركز المساعدة'],
  'Search help':['Buscar ayuda','البحث في المساعدة'],
  'Mark complete':['Marcar como completado','تحديد كمكتمل'],
  'Mark incomplete':['Marcar como pendiente','تحديد كغير مكتمل'],
  'What’s new':['Novedades','الجديد'],
  'Save name':['Guardar nombre','حفظ الاسم'],
  'Import files':['Importar archivos','استيراد ملفات'],
  'Add to queue':['Añadir a la cola','إضافة إلى قائمة الانتظار'],
  'Request limit':['Límite de solicitudes','حد الطلبات'],
  'Apply limit':['Aplicar límite','تطبيق الحد'],
  'Save estimate':['Guardar estimación','حفظ التقدير'],
  'Usage':['Uso','الاستخدام'],
  Lessons:['Lecciones','الدروس'], Support:['Asistencia','الدعم'], Profile:['Perfil','الملف الشخصي'],
  Advanced:['Avanzado','متقدم'], Back:['Atrás','رجوع'], Next:['Siguiente','التالي'], Done:['Listo','تم'],
  Settings:['Ajustes','الإعدادات'], Prompt:['Descripción','الوصف'], Model:['Modelo','النموذج'],
  Stop:['Detener','إيقاف'], Retry:['Reintentar','إعادة المحاولة'], Restore:['Restaurar','استعادة'],
  Projects:['Proyectos','المشاريع'], Favourites:['Favoritos','المفضلة'], Jobs:['Trabajos','المهام'],
  Home: ['Inicio', 'الرئيسية'], Image: ['Imagen', 'صورة'], Video: ['Vídeo', 'فيديو'], Audio: ['Audio', 'صوت'],
  Agentic: ['Agente', 'الوكيل'], Studios: ['Estudios', 'الاستوديوهات'], Community: ['Comunidad', 'المجتمع'],
  Contests: ['Concursos', 'المسابقات'], Arena: ['Arena', 'الساحة'], Learn: ['Aprender', 'تعلّم'], More: ['Más', 'المزيد'],
  New: ['Nuevo', 'جديد'], Library: ['Biblioteca', 'المكتبة'], Sources: ['Fuentes', 'المصادر'], Pricing: ['Precios', 'الأسعار'],
  'Get started': ['Empezar', 'ابدأ'], 'Sign in': ['Iniciar sesión', 'تسجيل الدخول'], Search: ['Buscar', 'بحث'],
  Create: ['Crear', 'إنشاء'], 'Create video': ['Crear vídeo', 'إنشاء فيديو'], 'Edit video': ['Editar vídeo', 'تحرير الفيديو'],
  Recreate: ['Recrear', 'إعادة الإنشاء'], Generate: ['Generar', 'توليد'], Download: ['Descargar', 'تنزيل'],
  'Cinema Studio': ['Estudio de cine', 'استوديو السينما'], 'Editing Room': ['Sala de edición', 'غرفة التحرير'],
  'Camera moves': ['Movimientos de cámara', 'حركات الكاميرا'], Effects: ['Efectos', 'المؤثرات'],
  Apps: ['Aplicaciones', 'التطبيقات'], Languages: ['Idiomas', 'اللغات'], Translate: ['Traducir', 'ترجمة'],
  'New project': ['Nuevo proyecto', 'مشروع جديد'], 'New contest': ['Nuevo concurso', 'مسابقة جديدة'],
  'Create contest': ['Crear concurso', 'إنشاء مسابقة'], 'Creative brief': ['Encargo creativo', 'الموجز الإبداعي'],
  'Write together': ['Escribir juntos', 'الكتابة معاً'], 'Start room': ['Crear sala', 'إنشاء غرفة'],
  'Join room': ['Unirse a la sala', 'الانضمام إلى الغرفة'], 'Add shot': ['Añadir plano', 'إضافة لقطة'],
  'Share your work': ['Comparte tu trabajo', 'شارك عملك'], 'Open project file': ['Abrir proyecto', 'فتح ملف مشروع'],
  'Your videos': ['Tus vídeos', 'فيديوهاتك'], 'Your images': ['Tus imágenes', 'صورك'], 'Your sounds': ['Tus sonidos', 'أصواتك'],
  'Train a LoRA': ['Entrenar una LoRA', 'تدريب LoRA'], 'Translate a video': ['Traducir un vídeo', 'ترجمة فيديو'],
  'Convert locally': ['Convertir localmente', 'تحويل محلي'], Cancel: ['Cancelar', 'إلغاء'], Save: ['Guardar', 'حفظ'],
  Open: ['Abrir', 'فتح'], Close: ['Cerrar', 'إغلاق'], Delete: ['Eliminar', 'حذف'], Export: ['Exportar', 'تصدير'],
  'Check my computer': ['Verificar mi equipo', 'فحص جهازي'], 'Create on your own GPU': ['Crea con tu GPU', 'أنشئ باستخدام معالج الرسوميات لديك'],
} as Record<string, [string, string]>;
export type Locale = 'en' | 'es' | 'ar';
interface Translator { translate(text: string): Promise<string>; destroy(): void }
type Factory = { create(options: { sourceLanguage: string; targetLanguage: string }): Promise<Translator> };
const key = 'openhiggsfield.language';
function initial(): Locale {
  try { const saved = localStorage.getItem(key); if (saved === 'es' || saved === 'ar') return saved; } catch { /* Private storage. */ }
  return 'en';
}
export const language = live(initial());
const engine = live<Translator | null>(null);
let session = 0;
export function chooseLanguage(value: Locale) {
  session++;
  engine.get()?.destroy();
  engine.set(null);
  language.set(value);
  try { localStorage.setItem(key, value); } catch { /* Changes still apply to this session. */ }
}
export async function translatePage() {
  const factory = (globalThis as typeof globalThis & { Translator?: Factory }).Translator;
  if (!factory) throw Error('This browser has no on-device Translator. Built-in labels remain available.');
  const targetLanguage = language.get();
  const active = ++session;
  const translator = await factory.create({ sourceLanguage: 'en', targetLanguage });
  if (active === session && targetLanguage === language.get()) {
    engine.get()?.destroy();
    engine.set(translator);
  }
  else translator.destroy();
}
export function useLanguage() {
  const locale = useLive(language);
  const translator = useLive(engine);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    if (locale === 'en') return;
    let active = true;
    const originals = new WeakMap<Text, { source: string; result: string }>();
    const cache = new Map<string, Promise<string>>();
    const attributes = ['aria-label','placeholder','title'];
    const originalsByElement = new WeakMap<Element, Map<string,{source:string;result:string}>>();
    function updateAttributes(element:Element) {
      if(element.closest('[translate="no"],[contenteditable]'))return;
      const previous=originalsByElement.get(element)??new Map<string,{source:string;result:string}>();
      for(const key of attributes){
        const source=element.getAttribute(key);
        if(!source||previous.get(key)?.result===source||!Object.hasOwn(labels,source))continue;
        const result=labels[source]![locale==='es'?0:1];
        previous.set(key,{source,result});
        originalsByElement.set(element,previous);
        if(result!==source)element.setAttribute(key,result);
      }
    }
    function controls(root:Node, visit:(element:Element)=>void){
      if(!(root instanceof Element))return;
      visit(root);
      root.querySelectorAll('[aria-label],[placeholder],[title]').forEach(visit);
    }
    function apply(text: Text) {
      if (!text.parentElement || text.parentElement.closest('script,style,code,pre,textarea,option,[translate="no"],[contenteditable]')) return;
      const source = text.data;
      if (originals.get(text)?.result === source) return;
      const words = source.trim();
      if (!/[A-Za-z]/.test(words) || words.length > 1200 || /^(https?:|blob:|data:)/.test(words)) return;
      function replace(value: string) {
        if (!active || !text.isConnected || text.data !== source || !value || value === words) return;
        const result = source.replace(words, () => value);
        originals.set(text, { source, result });
        text.data = result;
      }
      const local = Object.hasOwn(labels, words) && labels[words]![locale === 'es' ? 0 : 1];
      if (local) replace(local);
      else if (translator) {
        if (!cache.has(words)) cache.set(words, translator.translate(words).catch(() => words));
        void cache.get(words)!.then(replace);
      }
    }
    function visit(root: Node, callback: (node: Text) => void) {
      if (root.nodeType === Node.TEXT_NODE) return callback(root as Text);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) callback(walker.currentNode as Text);
    }
    const observer = new MutationObserver(records => {
      for (const r of records) if (r.type === 'characterData') apply(r.target as Text);
      else if (r.type === 'attributes') updateAttributes(r.target as Element);
      else for (const item of r.addedNodes) {
        visit(item, apply);
        controls(item, updateAttributes);
      }
    });
    visit(document.body, apply);
    controls(document.body, updateAttributes);
    observer.observe(document.body, { childList: true, characterData: true, subtree: true, attributeFilter:attributes });
    return () => {
      active = false;
      observer.disconnect();
      controls(document.body, element => {
        for(const [key,item] of originalsByElement.get(element)??[]){
          if(element.getAttribute(key)===item.result)element.setAttribute(key,item.source);
        }
      });
      visit(document.body, text => { const old = originals.get(text); if (old && text.data === old.result) text.data = old.source; });
    };
  }, [locale, translator]);
}
