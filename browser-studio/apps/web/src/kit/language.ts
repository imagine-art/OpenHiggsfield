import './language.css';
import { live } from '@openhiggsfield/studio-core';
import { useEffect } from 'react';
import { useLive } from './live.ts';

const labels = {
  'Free & open source':['Gratis y de código abierto','مجاني ومفتوح المصدر'],
  'No sign-up':['Sin registro','بدون تسجيل'],
  'Start for free':['Empieza gratis','ابدأ مجانًا'],
  Free:['Gratis','مجاني'],
  'Browser editing is free. AI providers may charge separately.':['La edición en el navegador es gratis. Los proveedores de IA pueden cobrar por separado.','التحرير في المتصفح مجاني. قد يفرض مزوّدو الذكاء الاصطناعي رسومًا منفصلة.'],
  'Browser editing is free. For AI generation, compare API prices or run a local model.':['La edición en el navegador es gratis. Para generar con IA, compara precios de API o usa un modelo local.','التحرير في المتصفح مجاني. للتوليد بالذكاء الاصطناعي، قارن أسعار الواجهات البرمجية أو استخدم نموذجًا محليًا.'],
  'How do you want to run it?':['¿Cómo quieres ejecutarlo?', 'كيف تريد تشغيله؟'],
  'Use API':['Usar una API','استخدام واجهة API'],
  'Run on your own GPU':['Usar tu propia GPU','التشغيل على معالج الرسومات الخاص بك'],
  'Compare prices and add your key once.':['Compara precios y añade tu clave una vez.','قارن الأسعار وأضف مفتاحك مرة واحدة.'],
  'Set up a model on your computer.':['Configura un modelo en tu ordenador.','جهّز نموذجًا على جهازك.'],
  'Text provider & API key':['Proveedor de texto y clave de API','مزوّد النصوص ومفتاح API'],
  'Text provider':['Proveedor de texto','مزوّد النصوص'],
  'Private launcher':['Lanzador privado','المشغّل الخاص'],
  'Copy command':['Copiar comando','نسخ الأمر'],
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
  // Reframe, its subject tracking and the file picker.
  'Reframe':['Reencuadrar','إعادة التأطير'],
  'Change the shape of a photo or clip by cropping it or extending the scene.':['Cambia el formato de una foto o un clip recortándolo o ampliando la escena.','غيّر شكل صورة أو مقطع بالاقتصاص أو بتوسيع المشهد.'],
  'Choose video':['Elegir vídeo','اختيار فيديو'],
  'Choose image':['Elegir imagen','اختيار صورة'],
  'Try an example':['Probar un ejemplo','تجربة مثال'],
  'Output shape':['Formato de salida','شكل الإخراج'],
  'Shape':['Forma','الشكل'],
  'Crop and zoom':['Recorte y zoom','الاقتصاص والتكبير'],
  'Reset':['Restablecer','إعادة الضبط'],
  'Framing':['Encuadre','التأطير'],
  'Fill':['Rellenar','ملء'],
  'Fit':['Ajustar','ملاءمة'],
  'Blur':['Desenfocar','تمويه'],
  'Zoom':['Zoom','التكبير'],
  'Horizontal position':['Posición horizontal','الموضع الأفقي'],
  'Vertical position':['Posición vertical','الموضع العمودي'],
  'Following a subject. Adjust its position within the crop. Zoom in for more room.':['Siguiendo un sujeto. Ajusta su posición dentro del recorte. Acerca el zoom para tener más margen.','يجري تتبّع عنصر. اضبط موضعه داخل الإطار. كبّر الصورة لمساحة أكبر.'],
  'Choose Fill to resume following the subject.':['Elige Rellenar para volver a seguir al sujeto.','اختر «ملء» لاستئناف تتبّع العنصر.'],
  'Position shifts the crop or the borders. Zoom in to adjust both axes.':['La posición desplaza el recorte o los bordes. Acerca el zoom para ajustar ambos ejes.','يحرّك الموضع الاقتصاص أو الحواف. كبّر الصورة لضبط المحورين.'],
  'Automatic fit. Choose Fill to crop, Fit for black borders or Blur to soften the edges.':['Ajuste automático. Elige Rellenar para recortar, Ajustar para bordes negros o Desenfocar para suavizar los bordes.','ملاءمة تلقائية. اختر «ملء» للاقتصاص أو «ملاءمة» لحواف سوداء أو «تمويه» لتنعيم الحواف.'],
  'Undo':['Deshacer','تراجع'],
  'Redo':['Rehacer','إعادة'],
  'Save draft':['Guardar borrador','حفظ المسودة'],
  'Update draft':['Actualizar borrador','تحديث المسودة'],
  'Reopen draft':['Reabrir borrador','إعادة فتح المسودة'],
  'Delete draft':['Eliminar borrador','حذف المسودة'],
  'Delete the saved draft from this browser?':['¿Eliminar de este navegador el borrador guardado?','هل تريد حذف المسودة المحفوظة من هذا المتصفح؟'],
  'Draft saved in this browser.':['Borrador guardado en este navegador.','حُفظت المسودة في هذا المتصفح.'],
  'The draft could not be saved. Free some browser storage and retry.':['No se pudo guardar el borrador. Libera espacio en el navegador e inténtalo de nuevo.','تعذّر حفظ المسودة. وفّر مساحة في تخزين المتصفح ثم أعد المحاولة.'],
  'The saved draft is unavailable. Choose a file to continue.':['El borrador guardado no está disponible. Elige un archivo para continuar.','المسودة المحفوظة غير متاحة. اختر ملفًا للمتابعة.'],
  'Could not read saved drafts. Allow browser storage and reload.':['No se pudieron leer los borradores. Permite el almacenamiento del navegador y recarga la página.','تعذّرت قراءة المسودات. اسمح بتخزين المتصفح ثم أعد تحميل الصفحة.'],
  'Extend the edges':['Ampliar los bordes','توسيع الحواف'],
  'Edge fill':['Relleno de bordes','تعبئة الحواف'],
  'Texture':['Textura','النسيج'],
  'My model':['Mi modelo','نموذجي'],
  'My key':['Mi clave','مفتاحي'],
  'Build the missing edges from nearby detail on this device.':['Crea los bordes que faltan en este dispositivo a partir del detalle cercano.','أنشئ الحواف الناقصة على هذا الجهاز من التفاصيل المجاورة.'],
  'Each shot gets a fixed background, best for a still camera. Use an MP4 up to 60 seconds.':['Cada plano recibe un fondo fijo, ideal para una cámara quieta. Usa un MP4 de hasta 60 segundos.','تحصل كل لقطة على خلفية ثابتة، وهذا أنسب لكاميرا ثابتة. استخدم ملف MP4 لا يتجاوز 60 ثانية.'],
  'Wan VACE generates moving borders on your connected computer. Choose a quarter-second to five-second MP4.':['Wan VACE genera bordes en movimiento en tu equipo conectado. Elige un MP4 de entre un cuarto de segundo y cinco segundos.','ينشئ Wan VACE حوافّ متحركة على جهازك المتصل. اختر ملف MP4 مدته بين ربع ثانية وخمس ثوانٍ.'],
  'Use Z-Image Turbo on this computer or Qwen Image Edit on your connected server.':['Usa Z-Image Turbo en este equipo o Qwen Image Edit en tu servidor conectado.','استخدم Z-Image Turbo على هذا الجهاز أو Qwen Image Edit على خادمك المتصل.'],
  'LTX Reframe on fal uses a centered Fit at 100% zoom. Use a square, 4:5, 16:9 or 9:16 MP4 up to 60 seconds.':['LTX Reframe en fal usa Ajustar centrado con zoom al 100 %. Usa un MP4 cuadrado, 4:5, 16:9 o 9:16 de hasta 60 segundos.','يستخدم LTX Reframe على fal وضع «ملاءمة» في المنتصف بتكبير 100%. استخدم ملف MP4 مربعًا أو 4:5 أو 16:9 أو 9:16 لا يتجاوز 60 ثانية.'],
  'Qwen Image Edit Plus on fal receives your picture and a border mask.':['Qwen Image Edit Plus en fal recibe tu imagen y una máscara de los bordes.','يتلقى Qwen Image Edit Plus على fal صورتك وقناعًا للحواف.'],
  'Review the upload first. Your account may be charged.':['Revisa antes lo que se va a subir. Es posible que se cobre a tu cuenta.','راجع ما سيُرفع أولًا. قد تُفرض رسوم على حسابك.'],
  'What to add':['Qué añadir','ما تريد إضافته'],
  'Continue the trees under a pink sky':['Continúa los árboles bajo un cielo rosado','أكمل الأشجار تحت سماء وردية'],
  'Set up edge fill':['Configurar el relleno de bordes','إعداد تعبئة الحواف'],
  'Generate edges':['Generar bordes','توليد الحواف'],
  'Download extended':['Descargar ampliado en','تنزيل النسخة الموسّعة بصيغة'],
  'Back to original':['Volver al original','العودة إلى الأصل'],
  'Save PNG':['Guardar PNG','حفظ PNG'],
  'Open in Editing Room':['Abrir en la Sala de edición','فتح في غرفة التحرير'],
  'PNG uses a 1920 px long edge.':['El PNG tiene 1920 px en el lado largo.','يبلغ الضلع الأطول في PNG ‏1920 بكسل.'],
  'Editing Room creates a new timeline. Trim, add captions and export there.':['La Sala de edición crea una línea de tiempo nueva. Recorta, añade subtítulos y exporta desde allí.','تنشئ غرفة التحرير خطًا زمنيًا جديدًا. قصّ المقطع وأضف الترجمة وصدّره من هناك.'],
  'Preview':['Vista previa','معاينة'],
  'Reframed preview':['Vista previa reencuadrada','معاينة بعد إعادة التأطير'],
  'Extended clip':['Clip ampliado','المقطع الموسّع'],
  'Extended picture':['Imagen ampliada','الصورة الموسّعة'],
  'Choose a video or image to start':['Elige un vídeo o una imagen para empezar','اختر فيديو أو صورة للبدء'],
  'Play':['Reproducir','تشغيل'],
  'Pause':['Pausar','إيقاف مؤقت'],
  'Reading the source':['Leyendo el original','جارٍ قراءة الملف الأصلي'],
  'Saving to Library':['Guardando en la Biblioteca','جارٍ الحفظ في المكتبة'],
  'Finding scene changes':['Buscando cambios de escena','جارٍ البحث عن تغيّرات المشهد'],
  'Preparing frame':['Preparando fotograma','جارٍ تجهيز الإطار'],
  'Saving frame':['Guardando fotograma','جارٍ حفظ الإطار'],
  'Saved to Library.':['Guardado en la Biblioteca.','تم الحفظ في المكتبة.'],
  'Picture saved to Library.':['Imagen guardada en la Biblioteca.','حُفظت الصورة في المكتبة.'],
  'Browser storage is full. Download your result to keep it.':['El almacenamiento del navegador está lleno. Descarga el resultado para conservarlo.','تخزين المتصفح ممتلئ. نزّل النتيجة للاحتفاظ بها.'],
  'Keep the downloaded picture. Browser storage could not save a Library copy.':['Conserva la imagen descargada. El navegador no pudo guardar una copia en la Biblioteca.','احتفظ بالصورة التي نزّلتها. تعذّر حفظ نسخة في المكتبة.'],
  'The example could not load. Choose a picture.':['No se pudo cargar el ejemplo. Elige una imagen.','تعذّر تحميل المثال. اختر صورة.'],
  'This browser cannot open that file.':['Este navegador no puede abrir ese archivo.','لا يستطيع هذا المتصفح فتح هذا الملف.'],
  'Select a video or still from Library.':['Selecciona un vídeo o una imagen de la Biblioteca.','اختر فيديو أو صورة من المكتبة.'],
  'Connect your fal key. Your file is sent only after review.':['Conecta tu clave de fal. El archivo solo se envía después de revisarlo.','اربط مفتاح fal. لا يُرسل ملفك إلا بعد المراجعة.'],
  'Connect ComfyUI with Wan VACE 1.3B.':['Conecta ComfyUI con Wan VACE 1.3B.','اربط ComfyUI مع Wan VACE 1.3B.'],
  'Set up Z-Image Turbo or connect ComfyUI with Qwen Image Edit.':['Configura Z-Image Turbo o conecta ComfyUI con Qwen Image Edit.','أعدّ Z-Image Turbo أو اربط ComfyUI مع Qwen Image Edit.'],
  'Choose Fit to see where the new edges will go.':['Elige Ajustar para ver dónde irán los bordes nuevos.','اختر «ملاءمة» لترى مكان الحواف الجديدة.'],
  'There is no empty space. Choose another shape or zoom out.':['No hay espacio vacío. Elige otro formato o aleja el zoom.','لا توجد مساحة فارغة. اختر شكلًا آخر أو صغّر الصورة.'],
  'Your source would be too narrow. Choose a closer shape.':['El original quedaría demasiado estrecho. Elige un formato más parecido.','سيصبح الأصل ضيقًا جدًا. اختر شكلًا أقرب إليه.'],
  'Trim your clip to between a quarter of a second and five seconds for this model.':['Recorta el clip a entre un cuarto de segundo y cinco segundos para este modelo.','قصّ المقطع لتكون مدته بين ربع ثانية وخمس ثوانٍ لهذا النموذج.'],
  'Reset your framing and choose Fit for centered cloud expansion.':['Restablece el encuadre y elige Ajustar para ampliar desde el centro en la nube.','أعد ضبط التأطير واختر «ملاءمة» للتوسيع السحابي من المنتصف.'],
  'Follow subject':['Seguir al sujeto','تتبّع العنصر'],
  'Review tracking':['Revisar el seguimiento','مراجعة التتبّع'],
  'Select a distinct detail on the first frame. Track it, then scrub through the source and select it again wherever the marker slips. Recheck scene changes before saving.':['Selecciona un detalle claro en el primer fotograma. Síguelo, recorre el original y vuelve a seleccionarlo donde se desvíe el marcador. Revisa los cambios de escena antes de guardar.','حدّد تفصيلًا واضحًا في الإطار الأول. تتبّعه ثم مرّر عبر الأصل وحدّده مجددًا حيث ينحرف المؤشر. راجع تغيّرات المشهد قبل الحفظ.'],
  'Mark subject':['Marcar el sujeto','تحديد العنصر'],
  'Use the arrow keys to adjust the marker':['Usa las teclas de flecha para ajustar el marcador','استخدم مفاتيح الأسهم لضبط المؤشر'],
  'Source time':['Tiempo del original','وقت الأصل'],
  'Start':['Inicio','البداية'],
  'Correction':['Corrección','تصحيح'],
  'Remove correction':['Quitar corrección','إزالة التصحيح'],
  'Review cuts and uncertain matches':['Revisar cortes y coincidencias dudosas','مراجعة القطعات والمطابقات غير المؤكدة'],
  'Jump to a frame':['Ir a un fotograma','الانتقال إلى إطار'],
  'Check subject':['Comprobar el sujeto','تحقّق من العنصر'],
  'Cut':['Corte','قطع'],
  'Match uncertain. Select the subject here to correct it.':['Coincidencia dudosa. Selecciona aquí el sujeto para corregirla.','المطابقة غير مؤكدة. حدّد العنصر هنا لتصحيحها.'],
  'Tracking progress':['Progreso del seguimiento','تقدّم التتبّع'],
  'Remove tracking':['Quitar el seguimiento','إزالة التتبّع'],
  'Stop tracking':['Detener el seguimiento','إيقاف التتبّع'],
  'Apply tracking':['Aplicar el seguimiento','تطبيق التتبّع'],
  'Track subject':['Seguir el movimiento','بدء التتبّع'],
  'Tracking runs in this browser. Fill keeps the subject in the crop where the source allows it. Fit and Blur pause tracking.':['El seguimiento se hace en este navegador. Rellenar mantiene al sujeto dentro del recorte cuando el original lo permite. Ajustar y Desenfocar pausan el seguimiento.','يعمل التتبّع في هذا المتصفح. يُبقي «ملء» العنصر داخل الإطار حيث يسمح الأصل. يوقف «ملاءمة» و«تمويه» التتبّع مؤقتًا.'],
  'Choose the source video again.':['Vuelve a elegir el vídeo original.','اختر الفيديو الأصلي مجددًا.'],
  'Choose a clip with a known duration.':['Elige un clip con una duración conocida.','اختر مقطعًا مدته معروفة.'],
  'This video could not be decoded. Choose another clip.':['No se pudo leer este vídeo. Elige otro clip.','تعذّرت قراءة هذا الفيديو. اختر مقطعًا آخر.'],
  'Choose a subject at the start of the clip.':['Elige un sujeto al principio del clip.','اختر عنصرًا في بداية المقطع.'],
  'Where from':['Origen','المصدر'],
  'Upload':['Subir','رفع'],
  'My library':['Mi biblioteca','مكتبتي'],
  'Elements':['Elementos','العناصر'],
  'Examples':['Ejemplos','أمثلة'],
  'Drop a picture here, or click to choose':['Suelta una imagen aquí o haz clic para elegirla','أفلت صورة هنا أو انقر للاختيار'],
  'Drop a clip here, or click to choose':['Suelta un clip aquí o haz clic para elegirlo','أفلت مقطعًا هنا أو انقر للاختيار'],
  'Drop a recording here, or click to choose':['Suelta una grabación aquí o haz clic para elegirla','أفلت تسجيلًا هنا أو انقر للاختيار'],
  'It stays in this browser until you generate with it. Up to 100 MB.':['Permanece en este navegador hasta que generes algo con él. Hasta 100 MB.','يبقى في هذا المتصفح حتى تستخدمه في التوليد. حتى 100 ميغابايت.'],
  'Nothing here yet':['Aún no hay nada aquí','لا يوجد شيء هنا بعد'],
  'What you make shows up here.':['Lo que crees aparecerá aquí.','سيظهر هنا ما تنشئه.'],
  'No elements yet':['Aún no hay elementos','لا توجد عناصر بعد'],
  'Create one':['Crear uno','إنشاء عنصر'],
  'Save a person, place or thing once and use it everywhere.':['Guarda una persona, un lugar o un objeto una vez y úsalo donde quieras.','احفظ شخصًا أو مكانًا أو شيئًا مرة واحدة واستخدمه في كل مكان.'],
  'Pictures made with ImagineArt, for trying a tool without your own.':['Imágenes creadas con ImagineArt para probar una herramienta sin las tuyas.','صور صُنعت باستخدام ImagineArt لتجربة أداة دون صورك.'],
  'That file is gone from this browser.':['Ese archivo ya no está en este navegador.','لم يعد هذا الملف موجودًا في هذا المتصفح.'],
  'Dismiss':['Descartar','تجاهل'],
  'Use':['Usar','استخدام'],
  'Silver bob':['Melena corta plateada','قصة شعر بوب فضية'],
  'Blue flask':['Frasco azul','قارورة زرقاء'],
  'Hikers on a dune':['Excursionistas en una duna','متنزهون على كثيب'],
  'Market in the rain':['Mercado bajo la lluvia','سوق تحت المطر'],
  'Rally car':['Coche de rally','سيارة رالي'],
  'Reading nook on a train':['Rincón de lectura en un tren','ركن للقراءة في قطار'],
  'Gate in the snow':['Puerta en la nieve','بوابة في الثلج'],
  'Stag and chandelier':['Ciervo y lámpara de araña','أيل وثريا'],
  // Motion Design, its layers and the preview.
  'Animate a title, chart or logo. Save editable versions in this browser.':['Anima un título, un gráfico o un logotipo. Guarda versiones editables en este navegador.','حرّك عنوانًا أو مخططًا أو شعارًا. احفظ نسخًا قابلة للتحرير في هذا المتصفح.'],
  'Motion in layers':['Movimiento por capas','حركة في طبقات'],
  'Shape a title, chart or logo with layers and timing curves. Preview each frame before you export.':['Da forma a un título, un gráfico o un logotipo con capas y curvas de tiempo. Revisa cada fotograma antes de exportar.','شكّل عنوانًا أو مخططًا أو شعارًا بالطبقات ومنحنيات التوقيت. عاين كل إطار قبل التصدير.'],
  'Animate your titles, charts and logos. Adjust the timing of each layer and save editable versions of your project in this browser.':['Anima tus títulos, gráficos y logotipos. Ajusta el tiempo de cada capa y guarda versiones editables del proyecto en este navegador.','حرّك عناوينك ومخططاتك وشعاراتك. اضبط توقيت كل طبقة واحفظ نسخًا قابلة للتحرير من مشروعك في هذا المتصفح.'],
  'Motion Design':['Diseño en movimiento','تصميم الحركة'],
  'TYPE　/　DATA　/　IDENTITY':['TEXTO　/　DATOS　/　IDENTIDAD','نص　/　بيانات　/　هوية'],
  'Edit title':['Editar título','تحرير العنوان'],
  'Inspect timeline ↓':['Ver línea de tiempo ↓','فحص الخط الزمني ↓'],
  'Data story template example':['Ejemplo de la plantilla Historia con datos','مثال على قالب قصة البيانات'],
  'Opening motion designs…':['Abriendo los diseños…','جارٍ فتح التصاميم…'],
  'Draft saved here':['Borrador guardado aquí','حُفظت المسودة هنا'],
  'Saving draft…':['Guardando borrador…','جارٍ حفظ المسودة…'],
  'Draft unsaved. Free browser storage and save again before leaving.':['Borrador sin guardar. Libera espacio en el navegador y guarda de nuevo antes de salir.','لم تُحفظ المسودة. وفّر مساحة في المتصفح واحفظ مجددًا قبل المغادرة.'],
  'Motion preview':['Vista previa del movimiento','معاينة الحركة'],
  'Layers on the preview':['Capas en la vista previa','الطبقات على المعاينة'],
  'Opening your logo…':['Abriendo tu logotipo…','جارٍ فتح شعارك…'],
  'Retry animation':['Reintentar la animación','إعادة محاولة الحركة'],
  'Preview position':['Posición de la vista previa','موضع المعاينة'],
  'Previous frame':['Fotograma anterior','الإطار السابق'],
  'Next frame':['Fotograma siguiente','الإطار التالي'],
  'Frame':['Fotograma','الإطار'],
  'of':['de','من'],
  'Scenes':['Escenas','المشاهد'],
  'scenes':['escenas','مشاهد'],
  'Scene':['Escena','المشهد'],
  'type':['texto','نص'],
  'chart':['gráfico','مخطط'],
  'logo':['logotipo','شعار'],
  'Type':['Texto','نص'],
  'Chart':['Gráfico','مخطط'],
  'Logo':['Logotipo','شعار'],
  'Add scene':['Añadir escena','إضافة مشهد'],
  'Duplicate':['Duplicar','تكرار'],
  'Earlier':['Antes','تقديم'],
  'Later':['Después','تأخير'],
  'Remove scene':['Quitar escena','إزالة المشهد'],
  'Edit scene':['Editar escena','تحرير المشهد'],
  'Edit motion':['Editar movimiento','تحرير الحركة'],
  'Design':['Diseño','التصميم'],
  'Layers':['Capas','الطبقات'],
  'Curve':['Curva','المنحنى'],
  'Versions':['Versiones','النسخ'],
  'Apply template':['Aplicar plantilla','تطبيق قالب'],
  'Choose a template…':['Elige una plantilla…','اختر قالبًا…'],
  'Title card':['Tarjeta de título','بطاقة عنوان'],
  'Data story':['Historia con datos','قصة بيانات'],
  'Identity':['Identidad','هوية'],
  'Animation':['Animación','الحركة'],
  'Headline':['Titular','العنوان الرئيسي'],
  'Eyebrow':['Antetítulo','العنوان التمهيدي'],
  'Chart or logo':['Gráfico o logotipo','المخطط أو الشعار'],
  'Progress line':['Línea de progreso','خط التقدم'],
  'Text':['Texto','نص'],
  '· hidden':['· oculta','· مخفية'],
  'Data · Label, value':['Datos · Etiqueta, valor','البيانات · التسمية، القيمة'],
  'Upload your logo':['Sube tu logotipo','ارفع شعارك'],
  'accent':['acento','التمييز'],
  'ink':['tinta','الحبر'],
  'background':['fondo','الخلفية'],
  'Duration':['Duración','المدة'],
  'Entrance speed':['Velocidad de entrada','سرعة الدخول'],
  'Raise':['Subir','رفع'],
  'Lower':['Bajar','خفض'],
  'Hide':['Ocultar','إخفاء'],
  'Show':['Mostrar','إظهار'],
  'Add text layer':['Añadir capa de texto','إضافة طبقة نص'],
  'Layer text':['Texto de la capa','نص الطبقة'],
  'Remove text layer':['Quitar capa de texto','إزالة طبقة النص'],
  'Drag a layer on the preview, or select one there and use the arrow keys. Press + or − to resize it, [ or ] to turn it and 0 to put it back. Hold Shift for larger steps.':['Arrastra una capa en la vista previa, o selecciónala allí y usa las flechas. Pulsa + o − para cambiar su tamaño, [ o ] para girarla y 0 para devolverla a su sitio. Mantén Mayús para avanzar más.','اسحب طبقة على المعاينة، أو حدّدها هناك واستخدم مفاتيح الأسهم. اضغط + أو − لتغيير حجمها، و[ أو ] لتدويرها، و0 لإعادتها إلى مكانها. استمر في الضغط على مفتاح العالي لخطوات أكبر.'],
  'Add keyframe':['Añadir fotograma clave','إضافة إطار رئيسي'],
  'Remove keyframe':['Quitar fotograma clave','إزالة الإطار الرئيسي'],
  'Layer keyframes':['Fotogramas clave de la capa','الإطارات الرئيسية للطبقة'],
  'Go to keyframe':['Ir al fotograma clave','الانتقال إلى الإطار الرئيسي'],
  'Keyframe position':['Posición del fotograma clave','موضع الإطار الرئيسي'],
  'Move the playhead, then adjust a slider to set a new keyframe. The curve controls motion between frames.':['Mueve el cabezal y ajusta un control para crear otro fotograma clave. La curva controla el movimiento entre fotogramas.','حرّك رأس التشغيل ثم اضبط شريط تمرير لإنشاء إطار رئيسي جديد. يتحكم المنحنى في الحركة بين الإطارات.'],
  'Add a keyframe to start animating these settings.':['Añade un fotograma clave para empezar a animar estos ajustes.','أضف إطارًا رئيسيًا لبدء تحريك هذه الإعدادات.'],
  'Position X':['Posición X','الموضع الأفقي (س)'],
  'Position Y':['Posición Y','الموضع العمودي (ص)'],
  'Size':['Tamaño','الحجم'],
  'Rotation':['Rotación','الدوران'],
  'Opacity':['Opacidad','العتامة'],
  'Layer start':['Inicio de la capa','بداية الطبقة'],
  'Layer end':['Fin de la capa','نهاية الطبقة'],
  'Entrance curve':['Curva de entrada','منحنى الدخول'],
  'Quick':['Rápida','سريع'],
  'Smooth':['Suave','ناعم'],
  'Linear':['Lineal','خطي'],
  'Accelerate':['Acelerar','متسارع'],
  'Time runs from left to right. The curve shapes entrances and the motion between keyframes in this scene.':['El tiempo avanza de izquierda a derecha. La curva da forma a las entradas y al movimiento entre fotogramas clave de esta escena.','يسير الوقت من اليسار إلى اليمين. يشكّل المنحنى حركات الدخول والحركة بين الإطارات الرئيسية في هذا المشهد.'],
  'Start X':['Inicio X','البداية س'],
  'Start Y':['Inicio Y','البداية ص'],
  'End X':['Fin X','النهاية س'],
  'End Y':['Fin Y','النهاية ص'],
  'Variant name':['Nombre de la variante','اسم النسخة'],
  'Open a copy to try a variation. Each version includes its source logos and all scenes.':['Abre una copia para probar una variación. Cada versión incluye sus logotipos originales y todas las escenas.','افتح نسخة لتجربة تنويع. تتضمن كل نسخة شعاراتها الأصلية وجميع المشاهد.'],
  'Open copy':['Abrir copia','فتح نسخة منفصلة'],
  'Delete version':['Eliminar versión','حذف النسخة'],
  'Delete this saved version? Your current draft stays open.':['¿Eliminar esta versión guardada? Tu borrador actual seguirá abierto.','هل تريد حذف هذه النسخة المحفوظة؟ ستبقى مسودتك الحالية مفتوحة.'],
  'Version saved in this browser.':['Versión guardada en este navegador.','حُفظت النسخة في هذا المتصفح.'],
  'Frame rate':['Fotogramas por segundo','معدل الإطارات'],
  'Render video':['Generar vídeo','إنشاء الفيديو'],
  'Save frame':['Guardar fotograma','حفظ الإطار'],
  'Export progress':['Progreso de la exportación','تقدّم التصدير'],
  'Your renders':['Tus vídeos e imágenes','مخرجاتك'],
  'Saved to your library.':['Guardado en tu biblioteca.','حُفظ في مكتبتك.'],
  'Enter one to six lines of type.':['Escribe de una a seis líneas de texto.','أدخل من سطر إلى ستة أسطر من النص.'],
  'Enter one to eight rows.':['Escribe de una a ocho filas.','أدخل من صف إلى ثمانية صفوف.'],
  'The logo could not be opened. Replace it with a PNG or JPEG, or remove it.':['No se pudo abrir el logotipo. Cámbialo por un PNG o JPEG, o quítalo.','تعذّر فتح الشعار. استبدله بملف PNG أو JPEG أو أزله.'],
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
/** The built-in label for text that never reaches the page, such as a browser confirmation. */
export function label(text: string, locale = language.get()) {
  return locale !== 'en' && Object.hasOwn(labels, text) ? labels[text]![locale === 'es' ? 0 : 1] : text;
}
/** "Keyframe 12" and "Text 2" end in a number that stays as it is. */
function numbered(source: string, locale: Locale) {
  const [, name, number] = /^(\D*\S)( \d+)$/.exec(source) ?? [];
  return name && Object.hasOwn(labels, name) ? label(name, locale) + number : source;
}
/** Menu buttons are named "Shape: 9:16". Translate the known name and keep the value. */
function accessibleName(source: string, locale: Locale) {
  if (Object.hasOwn(labels, source)) return label(source, locale);
  const end = source.indexOf(': ');
  const name = source.slice(0, end);
  return end > 0 && Object.hasOwn(labels, name) ? label(name, locale) + ': ' + label(source.slice(end + 2), locale) : numbered(source, locale);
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
    const attributes = ['aria-label','placeholder','title','alt'];
    const originalsByElement = new WeakMap<Element, Map<string,{source:string;result:string}>>();
    function updateAttributes(element:Element) {
      if(element.closest('[translate="no"],[contenteditable]'))return;
      const previous=originalsByElement.get(element)??new Map<string,{source:string;result:string}>();
      for(const key of attributes){
        const source=element.getAttribute(key);
        if(!source||previous.get(key)?.result===source)continue;
        const result=accessibleName(source,locale);
        if(result===source)continue;
        previous.set(key,{source,result});
        originalsByElement.set(element,previous);
        element.setAttribute(key,result);
      }
    }
    function controls(root:Node, visit:(element:Element)=>void){
      if(!(root instanceof Element))return;
      visit(root);
      root.querySelectorAll('[aria-label],[placeholder],[title],[alt]').forEach(visit);
    }
    function apply(text: Text) {
      if (!text.parentElement || text.parentElement.closest('script,style,code,pre,textarea,option:not([value]),[translate="no"],[contenteditable]')) return;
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
      const counted = local || numbered(words, locale);
      if (counted !== words) replace(counted);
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
