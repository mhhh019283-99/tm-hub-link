/* TM HUB i18n (Arabic / English) */
(() => {
  const DICT = {
    ar: {
      'app.name':'TM HUB · Link','brand.sub':'LINK · كاميرا · خريطة · موسيقى','splash.tag':'TM HUB · LINK · وضع القيادة',
      'splash.h1a':'كل ما تحتاجه','splash.h1b':'في رحلة واحدة','splash.lead':'كاميرا خلفية، خريطة أوفلاين، موسيقى، ويوتيوب — من تطبيق واحد.',
      'splash.openCamera':'فتح الكاميرا','splash.map':'الخريطة','home.features':'الميزات','home.oneApp':'تطبيق واحد',
      'feat.camera':'الكاميرا الخلفية','feat.camera.sub':'TM Cam · Wi-Fi · فتح يدوي','feat.map':'خريطة أوفلاين','feat.map.sub':'OpenStreetMap · بحث وأماكن',
      'feat.music':'الموسيقى','feat.music.sub':'ملفات محلية · مشغل كامل','feat.youtube':'يوتيوب','feat.youtube.sub':'مشغل رسمي · أونلاين',
      'home.noteTitle':'ملاحظة:','home.note':'يوتيوب يحتاج إنترنت، والكاميرا Wi-Fi تحتاج الاتصال بجهاز TM Cam. الخريطة والموسيقى يعملان بدون إنترنت.',
      'cam.eyebrow':'TM CAM','cam.title':'الكاميرا الخلفية','cam.disconnected':'غير متصلة','cam.emptyTitle':'TM Cam غير متصلة',
      'cam.emptyText':'أدخل رابط بث الكاميرا، أو جرّب وضع العرض التجريبي.','cam.connect':'اتصال TM Cam','cam.demo':'وضع تجريبي',
      'cam.device':'كاميرا الجهاز','cam.shot':'لقطة','cam.stop':'إيقاف','cam.full':'ملء الشاشة',
      'cam.urlPlaceholder':'أدخل رابط TM Cam (http://...)','cam.connectBtn':'اتصال','cam.clearBtn':'مسح',
      'cam.hint':'البث الحقيقي يعتمد على رابط TM Cam. إن لم يتوفر جهاز الكاميرا الآن، جرّب وضع العرض التجريبي أو «كاميرا الجهاز».',
      'map.eyebrow':'MAP','map.title':'الخريطة','map.online':'أونلاين','map.offline':'أوفلاين','map.searchPlaceholder':'ابحث عن مكان أو محل...',
      'map.search':'بحث','map.all':'الكل','map.shops':'محلات','map.hotels':'فنادق','map.food':'مطاعم','map.health':'صحة','map.services':'خدمات','map.fun':'ترفيه','map.landmark':'معالم',
      'map.myLocation':'موقعي','map.names':'أسماء الأماكن','map.download':'تحميل المنطقة','map.small':'صغيرة','map.medium':'متوسطة','map.large':'كبيرة','map.fullscreen':'ملء الشاشة','map.close':'إغلاق',
      'map.poiLoading':'تُحمّل أسماء الأماكن تلقائياً حول الخريطة.','map.notice':'الخريطة هي OpenStreetMap وليست Google Maps. تعمل أوفلاين بعد «تحميل المنطقة». أسماء المحلات والفنادق والمطاعم والخدمات تُحمّل تلقائياً عند فتح الخريطة وتظهر على العلامات فوق المكان مباشرة. على آيباد Wi-Fi فقط قد لا يظهر موقعك المتحرك بدون GPS.',
      'music.eyebrow':'MEDIA','music.title':'الموسيقى ويوتيوب','music.local':'موسيقى من جهازك','music.localSub':'تعمل أوفلاين.','music.add':'إضافة أغاني','music.noTrack':'لا يوجد عنوان','music.choose':'اختر ملفاً صوتياً','music.empty':'لم تتم إضافة أغاني بعد.',
      'music.hint':'الأغاني التي تضيفها تُحفظ داخل التطبيق وتبقى بعد إغلاقه وتعمل بدون إنترنت. اضغط ✕ لحذف أغنية من القائمة.','music.delete':'حذف',
      'yt.title':'YouTube','yt.sub':'يعمل داخل التطبيق','yt.online':'ONLINE','yt.searchPlaceholder':'ابحث في يوتيوب داخل التطبيق...','yt.search':'بحث',
      'yt.quran':'قرآن','yt.arabic':'أغاني عربية','yt.news':'أخبار','yt.funny':'مقاطع مضحكة','yt.trending':'الرائج','yt.subs':'قنواتي','yt.openExternal':'فتح يوتيوب','yt.loadMore':'تحميل المزيد',
      'yt.hint':'يبحث داخل التطبيق بدون مفتاح سيرفر عبر وسيط محلي. يمكنك أيضاً حفظ مفتاح YouTube Data API اختياري في الإعدادات لعرض القنوات. لا يتم تنزيل الفيديو أو تجاوز الإعلانات؛ التشغيل يتم عبر مشغل YouTube الرسمي.',
      'settings.eyebrow':'SETTINGS','settings.title':'الإعدادات','settings.language':'اللغة','settings.languageSub':'اختر لغة التطبيق كاملة.','settings.app':'التطبيق','settings.version':'الإصدار:','settings.storage':'مساحة التخزين:',
      'settings.clearMap':'مسح كاش الخريطة','settings.reset':'إعادة ضبط التطبيق','settings.camTitle':'إعداد رابط TM Cam','settings.camSave':'حفظ الرابط',
      'settings.ytTitle':'YouTube Data API','settings.ytPlaceholder':'مفتاح YouTube Data API (اختياري)','settings.ytSave':'حفظ','settings.ytRemove':'إزالة',
      'settings.ytHint':'المفتاح اختياري ويُستخدم فقط لميزة «قنواتي». البحث يعمل بدون مفتاح. يُحفظ محلياً على هذا الجهاز فقط (لا يُرفع إلى أي خادم).',
      'settings.mapTitle':'مركز الخريطة','settings.lat':'خط العرض','settings.lng':'خط الطول','settings.saveCenter':'حفظ المركز','settings.useLocation':'استخدم موقعي',
      'settings.aboutTitle':'حول TM HUB','settings.about':'TM HUB · Link نسخة ويب خفيفة تعمل من المتصفح (PWA). الكاميرا تتصل بجهاز TM Cam. الموسيقى تعمل أوفلاين داخل الجهاز. الخريطة OpenStreetMap وليست Google Maps. لا يتم تحميل بيانات يوتيوب.','settings.links':'روابط',
      'install.title':'ثبّت TM HUB على جهازك','install.text':'يعمل كتطبيق كامل بدون شريط متصفح.','install.install':'تثبيت','install.later':'لاحقاً',
      'install.iosTitle':'تثبيت على iPhone / iPad','install.iosText':'1. افتح هذا الرابط في Safari.\n2. اضغط زر المشاركة (مربع وسهم للأعلى).\n3. اختر «إضافة إلى الشاشة الرئيسية» Add to Home Screen.\n4. اضغط إضافة.\n\nملاحظة: iOS لا يسمح بالتثبيت التلقائي مثل أندرويد.',
      'install.androidTitle':'تثبيت على Android','install.androidText':'1. افتح هذا الرابط في Chrome.\n2. اضغط قائمة ⋮ ثم «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».\n3. أكّد التثبيت.\n\nإذا لم يظهر زر التثبيت، افتح التطبيق عبر HTTPS أولاً.',
      'install.copy':'نسخ الرابط','install.copyOk':'تم نسخ الرابط.','install.copyFail':'تعذر نسخ الرابط تلقائياً.',
      'nav.home':'الرئيسية','nav.cam':'الكاميرا','nav.map':'الخريطة','nav.music':'الموسيقى','nav.settings':'الإعدادات','footer.ready':'TM HUB · Link جاهز','footer.by':'by TM',
      'status.notConnected':'غير متصل','status.connected':'متصل','status.connecting':'جارٍ الاتصال...','status.saved':'تم الحفظ','status.noData':'لا توجد بيانات',
      'toast.cameraStopped':'تم إيقاف الكاميرا.','toast.cameraUrlEmpty':'أدخل رابط بث TM Cam أولاً، أو استخدم الوضع التجريبي.','toast.cameraUrlBad':'رابط الكاميرا غير صالح. استخدم رابط http أو https فقط.',
      'toast.hlsLoaded':'تم تحميل رابط HLS. اضغط تشغيل إذا لم يبدأ تلقائياً.','toast.demoMode':'وضع تجريبي: هذه ليست كاميرا حقيقية.','toast.deviceCamUnsupported':'كاميرا الجهاز غير مدعومة في هذا المتصفح.',
      'toast.deviceCamOn':'تم تشغيل كاميرا الجهاز للاختبار.','toast.deviceCamDenied':'تعذر الوصول لكاميرا الجهاز. تحقق من الصلاحيات.','toast.noCamera':'لا توجد كاميرا متصلة.',
      'toast.demoNoShot':'الوضع التجريبي لا ينتج لقطة حقيقية.','toast.streamNotReady':'البث لم يكتمل تحميله بعد.','toast.shotSaved':'تم حفظ اللقطة.','toast.shotFail':'تعذر حفظ اللقطة. قد يمنع بث الكاميرا CORS.',
      'toast.fullscreenUnsupported':'ملء الشاشة غير مدعوم هنا.','toast.fullscreenFail':'تعذر تفعيل ملء الشاشة.','toast.camCleared':'تم مسح رابط الكاميرا.',
      'toast.locationDisabled':'تم إيقاف تحديد الموقع لحماية الخصوصية.', 'toast.locationDenied':'تم رفض صلاحية الموقع. فعّلها من إعدادات المتصفح.','toast.locationUnavailable':'تعذر تحديد الموقع. تأكد من تشغيل GPS أو خدمة الموقع.','toast.locationTimeout':'انتهت مهلة تحديد الموقع. حاول مرة أخرى في مكان مكشوف.',
      'toast.locationUnsupported':'المتصفح لا يدعم تحديد الموقع.','toast.locationSecure':'تحديد الموقع يحتاج HTTPS أو localhost.','toast.locationDenied':'تم رفض صلاحية الموقع. فعّلها من إعدادات المتصفح.', 'toast.locationUnavailable':'تعذر تحديد الموقع. تأكد من تشغيل GPS أو خدمة الموقع.', 'toast.locationTimeout':'انتهت مهلة تحديد الموقع. حاول مرة أخرى.', 'toast.locationFail':'تعذر تحديد الموقع.', 'toast.locationUpdated':'تم تحديث موقعك.',
      'toast.poiLoading':'جارٍ تحميل أسماء الأماكن...','toast.poiShown':'تم إظهار أسماء الأماكن.','toast.poiHidden':'تم إخفاء أسماء الأماكن؛ اضغط العلامة لعرضها.',
      'toast.mapCached':'تم تخزين {n} بلاطة ({size}).','toast.mapCacheFail':'تعذر تخزين الخريطة. تأكد من الاتصال وحاول مرة أخرى.','toast.mapCacheCleared':'تم مسح كاش الخريطة.','toast.mapCacheClearFail':'تعذر مسح كاش الخريطة.',
      'toast.searching':'جارٍ البحث...','toast.noResults':'لم يتم العثور على نتائج.','toast.searchFail':'تعذر البحث الآن. تحقق من الاتصال.',
      'toast.ytSearching':'جارٍ البحث في يوتيوب...','toast.ytNoResults':'لا توجد نتائج. جرّب كلمة أخرى.','toast.ytFail':'تعذر البحث في يوتيوب الآن. تحقق من الاتصال أو جرّب لاحقاً.','toast.ytEmptyQuery':'اكتب كلمة للبحث في يوتيوب.',
      'toast.resetDone':'تمت إعادة الضبط.','toast.linkCopied':'تم نسخ الرابط.','toast.linkCopyFail':'تعذر نسخ الرابط تلقائياً.','toast.saved':'تم الحفظ.',
      'toast.langChanged':'تم تغيير لغة التطبيق.',
      'map.statusLoading':'جارٍ تحميل أسماء الأماكن القريبة...','map.statusNone':'لا توجد أسماء أماكن مسجلة في OpenStreetMap ضمن 6 كم. جرّب تحريك الخريطة أو التقريب على مدينة.','map.statusFail':'تعذر تحميل أسماء الأماكن الآن. حرّك الخريطة أو اضغط «أسماء الأماكن» للمحاولة.',
      'map.retry':'إعادة تحميل الخريطة','map.fallback':'تم تشغيل خريطة بديلة لأن خادم الخريطة الأساسي لم يستجب.','map.public':'أماكن عامة','map.other':'أماكن',
      'map.statusGrouped':'{n} مكان ({group}) · OpenStreetMap','map.statusNoGroup':'لا توجد نتائج في «{group}» قرب هذا الموقع.','map.statusNoneNear':'لا توجد أسماء مسجلة قرب هذا الموقع.',
      'map.poiOffline':'أوفلاين: أسماء الأماكن تحتاج إنترنت. الخريطة المخزنة تعمل.','map.searchEmptyQuery':'اكتب اسم مكان أو محل أولاً.','map.searchOffline':'البحث عن الأماكن يحتاج إنترنت. الخريطة المحمّلة تعمل أوفلاين.',
      'map.searchNoResults':'لم أجد نتائج. جرّب اسماً آخر أو ابحث بالإنجليزية.','map.searchFound':'تم العثور على {n} نتيجة. اختر واحدة.','map.movedTo':'تم الانتقال إلى {name}.','map.searchFail':'تعذر البحث في الخريطة. تحقق من الاتصال وحاول مجدداً.',
      'map.distanceM':'{n} م','map.distanceKm':'{n} كم','map.place':'مكان',
      'music.nowPlaying':'قيد التشغيل','music.localSource':'موسيقى محلية'
    },
    en: {
      'app.name':'TM HUB · Link','brand.sub':'LINK · Camera · Map · Music','splash.tag':'TM HUB · LINK · Drive mode',
      'splash.h1a':'Everything you need','splash.h1b':'in one trip','splash.lead':'Rear camera, offline map, music, and YouTube — in one app.',
      'splash.openCamera':'Open camera','splash.map':'Map','home.features':'Features','home.oneApp':'One app',
      'feat.camera':'Rear camera','feat.camera.sub':'TM Cam · Wi-Fi · Manual open','feat.map':'Offline map','feat.map.sub':'OpenStreetMap · Search & places',
      'feat.music':'Music','feat.music.sub':'Local files · Full player','feat.youtube':'YouTube','feat.youtube.sub':'Official player · Online',
      'home.noteTitle':'Note:','home.note':'YouTube needs internet and Wi-Fi camera needs a TM Cam connection. Map and music work offline.',
      'cam.eyebrow':'TM CAM','cam.title':'Rear camera','cam.disconnected':'Disconnected','cam.emptyTitle':'TM Cam not connected',
      'cam.emptyText':'Enter a TM Cam stream URL, or try demo mode.','cam.connect':'Connect TM Cam','cam.demo':'Demo mode',
      'cam.device':'Device camera','cam.shot':'Snapshot','cam.stop':'Stop','cam.full':'Fullscreen',
      'cam.urlPlaceholder':'Enter TM Cam URL (http://...)','cam.connectBtn':'Connect','cam.clearBtn':'Clear',
      'cam.hint':'Real streaming depends on a TM Cam URL. If no camera device is available now, try demo mode or “Device camera”.',
      'map.eyebrow':'MAP','map.title':'Map','map.online':'Online','map.offline':'Offline','map.searchPlaceholder':'Search for a place or shop...',
      'map.search':'Search','map.all':'All','map.shops':'Shops','map.hotels':'Hotels','map.food':'Food','map.health':'Health','map.services':'Services','map.fun':'Fun','map.landmark':'Landmarks',
      'map.myLocation':'My location','map.names':'Place names','map.download':'Download area','map.small':'Small','map.medium':'Medium','map.large':'Large','map.fullscreen':'Fullscreen','map.close':'Close',
      'map.poiLoading':'Loading nearby place names automatically.','map.notice':'This map is OpenStreetMap, not Google Maps. It works offline after “Download area”. Nearby shop/hotel/restaurant/service names load automatically and appear directly above each place. On a Wi-Fi-only iPad, moving location may be unavailable without GPS.',
      'music.eyebrow':'MEDIA','music.title':'Music & YouTube','music.local':'Music from your device','music.localSub':'Works offline.','music.add':'Add songs','music.noTrack':'No track','music.choose':'Choose an audio file','music.empty':'No songs added yet.',
      'music.hint':'Songs you add are saved inside the app, stay after closing it, and work offline. Press ✕ to remove a song from the list.','music.delete':'Delete',
      'yt.title':'YouTube','yt.sub':'Plays inside the app','yt.online':'ONLINE','yt.searchPlaceholder':'Search YouTube inside the app...','yt.search':'Search',
      'yt.quran':'Quran','yt.arabic':'Arabic music','yt.news':'News','yt.funny':'Funny clips','yt.trending':'Trending','yt.subs':'My channels','yt.openExternal':'Open YouTube','yt.loadMore':'Load more',
      'yt.hint':'Search works inside the app through the local proxy (no server key needed). You can also save an optional YouTube Data API key in settings for “My channels”. Videos are not downloaded and ads are not bypassed; playback uses the official YouTube player.',
      'settings.eyebrow':'SETTINGS','settings.title':'Settings','settings.language':'Language','settings.languageSub':'Choose the full app language.','settings.app':'App','settings.version':'Version:','settings.storage':'Storage:',
      'settings.clearMap':'Clear map cache','settings.reset':'Reset app','settings.camTitle':'TM Cam URL setting','settings.camSave':'Save URL',
      'settings.ytTitle':'YouTube Data API','settings.ytPlaceholder':'YouTube Data API key (optional)','settings.ytSave':'Save','settings.ytRemove':'Remove',
      'settings.ytHint':'The key is optional and used only for “My channels”. Search works without a key. It is stored locally on this device only (never uploaded).',
      'settings.mapTitle':'Map center','settings.lat':'Latitude','settings.lng':'Longitude','settings.saveCenter':'Save center','settings.useLocation':'Use my location',
      'settings.aboutTitle':'About TM HUB','settings.about':'TM HUB · Link is a lightweight web app (PWA). The camera connects to a TM Cam device. Music works offline on the device. The map is OpenStreetMap, not Google Maps. YouTube data is not downloaded.','settings.links':'Links',
      'install.title':'Install TM HUB on your device','install.text':'Works like a full app without a browser bar.','install.install':'Install','install.later':'Later',
      'install.iosTitle':'Install on iPhone / iPad','install.iosText':'1. Open this link in Safari.\n2. Tap Share (square with arrow).\n3. Choose “Add to Home Screen”.\n4. Tap Add.\n\nNote: iOS does not allow automatic install like Android.',
      'install.androidTitle':'Install on Android','install.androidText':'1. Open this link in Chrome.\n2. Tap ⋮ menu then “Install app” or “Add to Home screen”.\n3. Confirm install.\n\nIf the install button does not appear, open the app over HTTPS first.',
      'install.copy':'Copy link','install.copyOk':'Link copied.','install.copyFail':'Could not copy link automatically.',
      'nav.home':'Home','nav.cam':'Camera','nav.map':'Map','nav.music':'Music','nav.settings':'Settings','footer.ready':'TM HUB · Link ready','footer.by':'by TM',
      'status.notConnected':'Disconnected','status.connected':'Connected','status.connecting':'Connecting...','status.saved':'Saved','status.noData':'No data',
      'toast.cameraStopped':'Camera stopped.','toast.cameraUrlEmpty':'Enter a TM Cam stream URL first, or use demo mode.','toast.cameraUrlBad':'Invalid camera URL. Use http or https only.',
      'toast.hlsLoaded':'HLS stream loaded. Press play if it does not start automatically.','toast.demoMode':'Demo mode: this is not a real camera.','toast.deviceCamUnsupported':'Device camera is not supported in this browser.',
      'toast.deviceCamOn':'Device camera started for testing.','toast.deviceCamDenied':'Could not access the device camera. Check permissions.','toast.noCamera':'No camera connected.',
      'toast.demoNoShot':'Demo mode does not produce a real snapshot.','toast.streamNotReady':'The stream has not finished loading yet.','toast.shotSaved':'Snapshot saved.','toast.shotFail':'Could not save snapshot. The camera stream may block CORS.',
      'toast.fullscreenUnsupported':'Fullscreen is not supported here.','toast.fullscreenFail':'Could not enable fullscreen.','toast.camCleared':'Camera URL cleared.',
      'toast.locationDenied':'Location permission was denied. Enable it in browser settings.','toast.locationUnavailable':'Could not determine location. Make sure GPS/location service is on.','toast.locationTimeout':'Location request timed out. Try again in an open area.',
      'toast.locationUnsupported':'This browser does not support geolocation.','toast.locationSecure':'Geolocation requires HTTPS or localhost.','toast.locationDisabled':'Location is disabled for privacy.', 'toast.locationDenied':'Location permission denied. Enable it in browser settings.', 'toast.locationUnavailable':'Could not determine location. Make sure GPS/location is on.', 'toast.locationTimeout':'Location request timed out. Try again.', 'toast.locationFail':'Could not determine location.', 'toast.locationUpdated':'Your location was updated.',
      'toast.poiLoading':'Loading nearby place names...','toast.poiShown':'Place names are now shown.','toast.poiHidden':'Place names hidden; tap a marker to see its name.',
      'toast.mapCached':'Stored {n} tiles ({size}).','toast.mapCacheFail':'Could not store the map. Check connection and try again.','toast.mapCacheCleared':'Map cache cleared.','toast.mapCacheClearFail':'Could not clear map cache.',
      'toast.searching':'Searching...','toast.noResults':'No results found.','toast.searchFail':'Search failed now. Check your connection.',
      'toast.ytSearching':'Searching YouTube...','toast.ytNoResults':'No results. Try another query.','toast.ytFail':'Could not search YouTube now. Check connection or try later.','toast.ytEmptyQuery':'Type a query to search YouTube.',
      'toast.resetDone':'Reset complete.','toast.linkCopied':'Link copied.','toast.linkCopyFail':'Could not copy the link automatically.','toast.saved':'Saved.',
      'toast.langChanged':'App language changed.',
      'map.statusLoading':'Loading nearby place names...','map.statusNone':'No named places found in OpenStreetMap within 6 km. Try moving the map or zooming into a city.','map.statusFail':'Could not load place names now. Move the map or press “Place names” to retry.',
      'map.retry':'Reload map','map.fallback':'Switched to an alternate map because the primary tile server did not respond.','map.public':'Public places','map.other':'Places',
      'map.statusGrouped':'{n} places ({group}) · OpenStreetMap','map.statusNoGroup':'No results in “{group}” near this location.','map.statusNoneNear':'No named places registered near this location.',
      'map.poiOffline':'Offline: place names need internet. The downloaded map still works.','map.searchEmptyQuery':'Type a place or shop name first.','map.searchOffline':'Place search needs internet. The downloaded map works offline.',
      'map.searchNoResults':'No results. Try another name or search in English.','map.searchFound':'Found {n} results. Pick one.','map.movedTo':'Moved to {name}.','map.searchFail':'Map search failed. Check your connection and try again.',
      'map.distanceM':'{n} m','map.distanceKm':'{n} km','map.place':'Place',
      'music.nowPlaying':'Now playing','music.localSource':'Local music'
    }
  };

  const LANG_KEY = 'tmhub.lang';
  const getLang = () => {
    const v = localStorage.getItem(LANG_KEY);
    return v && DICT[v] ? v : 'ar';
  };
  const t = (key, vars) => {
    const lang = window.__tmLang || getLang();
    let s = (DICT[lang] && DICT[lang][key]) || (DICT.ar && DICT.ar[key]) || key;
    if (vars) Object.keys(vars).forEach((k) => { s = s.replace('{' + k + '}', String(vars[k])); });
    return s;
  };
  const applyLang = (lang) => {
    const use = DICT[lang] ? lang : 'ar';
    window.__tmLang = use;
    localStorage.setItem(LANG_KEY, use);
    document.documentElement.lang = use;
    document.documentElement.dir = use === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach((el) => { const k = el.getAttribute('data-i18n'); if (k) el.textContent = t(k); });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => { const k = el.getAttribute('data-i18n-html'); if (k) el.textContent = t(k); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { const k = el.getAttribute('data-i18n-placeholder'); if (k) el.setAttribute('placeholder', t(k)); });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => { const k = el.getAttribute('data-i18n-title'); if (k) el.setAttribute('title', t(k)); });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => { const k = el.getAttribute('data-i18n-aria'); if (k) el.setAttribute('aria-label', t(k)); });
    const sel = document.getElementById('langSelect');
    if (sel) sel.value = use;
  };
  window.TM_I18N = { DICT, t, applyLang, getLang, LANG_KEY };
  // apply early for static content
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => applyLang(getLang()));
  else applyLang(getLang());
})();
