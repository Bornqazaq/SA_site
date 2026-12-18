# PERSONAL MASTER ROADMAP TRACKER
## Yeni ChatGPT projesi için bağlam ve teknik şartname (Technical Specification / Техническое задание)

Bu dosyayı ve beraberindeki `master_roadmap.pdf` dosyasını yeni ChatGPT projesinin bağlamı olarak kullan. Bana yalnızca tavsiye verme; bu projeyi adım adım planlamama, geliştirmeme, test etmeme ve kendi domainimde yayınlamama yardımcı ol. PDF, üzerinde anlaştığımız öğrenme planının görsel referansıdır. Aşağıdaki site özellikleri ise önerilen MVP kapsamıdır; kesinleştirmeden gereksiz özellik veya teknoloji ekleme.

## 1. Benim durumum ve hedeflerim

- Üniversitede yazılım/IT eğitimi alıyorum. Teorik bilgim ve ticari proje tecrübem var; daha önce web siteleri, oyunlar ve Git ile çalıştım. Ancak çalışmalarımın önemli kısmında AI kullandım ve bağımsız kod yazma pratiğim zayıf. Başlangıçta kısa bir pratik değerlendirmeyle hangi temelleri gerçekten bildiğimi belirle.
- Hedefim 6–12 ay içinde işe başvurabilecek Full Stack becerisi edinmek ve aynı zamanda kendi ürünlerimi geliştirebilmek. Hedef şirketlerimden biri Higgsfield AI; güncel ilanlarının koşulları bu konuşmada doğrulanmadı.
- Normal üniversite günlerinde en fazla 2–3 saat; tatilde kapasiteme göre 10 saate kadar çalışabilirim. Bunlar üst sınırlar, günlük zorunlu hedefler değil.
- Programlama dışındaki kişisel hedefim: bildiğim dört dilin her birini C2 düzeyine geliştirmek — Rusça, Kazakça, İngilizce ve Türkçe. Mevcut seviyelerim henüz değerlendirilmedi; bu dil hedefi için süre veya son tarih olmayacak.
- Dil pratiği için bazı günler yalnızca İngilizce, bazı günler yalnızca Türkçe, Rusça veya Kazakça konuşmak isteyebilirim. Günün dilini ben seçerim; o günkü konuşma ve açıklamalar seçtiğim dilde olsun. İngilizce teknik kaynaklar sorun değil; teknoloji adları ve teknik terimler orijinal İngilizce kalabilir. Açıklamalar kısa ve anlaşılır olsun.
- Full Stack önceliğim: iş, gelir ve maddi bağımsızlık. Mobile Development ikinci uzmanlık alanım: aynı kod tabanıyla Android ve iOS. Game Development uzun vadeli asıl ilgi/kariyer hedefim; stüdyo kurmak veya bir şirkette çalışmak konusunda henüz karar vermedim. Cybersecurity kişisel ilgi alanım, ayrı bir meslek hedefi değil.
- Farklı alanlar arasında kolay geçebilmek istiyorum. Dört bağımsız, birbirinden kopuk plan değil; ortak temelleri ve geçiş noktaları olan tek bir Master Roadmap istiyorum. Zaman kaybı ve gereksiz alternatif stack'lerden kaçın.
- Öğrenirken AI'dan açıklama, ipucu, hata analizi ve code review alacağım; önce kendim çözmeye çalışacağım. Önerilen oran %30 teori, %70 pratik. Haftada mümkünse küçük bir bağımsız çıktı veya GitHub commit/repository; büyük projelerde haftalık milestone yeterli.

## 2. Öğrenme içeriği ve bağımlılıklar

### A. Ortak temel (öncelik 1)
1. HTML: semantic markup, forms, accessibility temeli.
2. CSS: layout, Flexbox, Grid, Responsive Design.
3. JavaScript: variables, functions, arrays/objects, DOM, events, modules, async/await, fetch, error handling, programlama ve veri yapısı temelleri.
4. TypeScript: types, interfaces, generics temeli, type safety.
5. Git & GitHub: commits, branches, merges, pull requests; ilk günden paralel öğren.
6. Terminal, npm, HTTP/JSON ve debugging: ilgili projeler içinde öğren.

### B. Web Frontend (öncelik 1)
- React: components, props, state, hooks, forms, routing, API entegrasyonu.
- Next.js: React tabanlı framework; routing, rendering, SEO ve server/client ayrımı. React temellerinden sonra.
- Responsive Design, Tailwind CSS (isteğe bağlı), accessibility, state management (önce React'in kendi araçları, gerekirse Redux Toolkit/TanStack Query), testing (ör. Vitest, Playwright).
- Bu konular ayrı birer uzun kurs olmak zorunda değil; pratik proje görevleriyle öğren.

### C. Ortak Backend ve Database (öncelik 1)
- Node.js → Express.js → HTTP/REST API geliştirme → SQL → PostgreSQL.
- CRUD, schema design, ilişkiler, migrations, validation, error handling, authentication/authorization, güvenlik, test, logging.
- Deployment, environment variables, temel Docker ve CI/CD. Database erişiminde önce SQL öğren; gerekirse ORM ekle.
- Next.js server/route özellikleri ayrı API sunucusuna alternatif olabilir; her ikisini aynı uygulamada gereksiz yere zorunlu kılma. Web ve Mobile aynı API ve database'i kullanabilsin.
- NoSQL/MongoDB, Python backend, diğer framework'ler şimdilik zorunlu değil.

### D. Cross-platform Mobile Development (öncelik 2)
- JavaScript/TypeScript + React bilgisi ortak temel. Web için kullanılan Next.js mobil uygulama framework'ü değildir.
- React Native → Expo → Expo Router (navigation).
- Mobil UI/layout, platform farkları, state management, REST API, auth ve secure token storage, local storage, offline/error/loading states, device permissions/APIs, push notifications, test, Android/iOS build ve App Store / Google Play yayınlama.
- Swift, Kotlin ve Flutter başlangıç için zorunlu değil. Native özellik gerektiğinde yeniden değerlendir.
- Çıktı: ortak Backend'i kullanan bir Android/iOS uygulaması.

### E. Game Development (uzun vadeli)
- Programlama temelleri → C# → OOP → Unity.
- Game mathematics (vectors, coordinates, trigonometry), physics, input, scenes, game mechanics, UI, save/load, debugging, optimization, build/publishing.
- Önce küçük bağımsız oyunlar. İlk dönemde ana Full Stack hedefini aksatmayacak şekilde, istersen yan çalışma olarak ilerle.

### F. Cybersecurity (kişisel ilgi)
- Linux, networking (TCP/IP, DNS, HTTP/S), Python scripting/automation, web security, OWASP, temel cryptography ve güvenli yazılım geliştirme.
- Pentesting yalnızca izinli sistemler ve eğitim laboratuvarlarında. Full Stack projesinin güvenliğiyle bağlantı kur.

### Önerilen 6–12 aylık zaman çizelgesi
- Ay 1–2: ortak temel, bağımsız küçük web/JS projeleri.
- Ay 3–4: React, Next.js ve API kullanan web uygulaması.
- Ay 5–6: backend/database; auth, CRUD, test ve deployment içeren çalışan Full Stack proje.
- Ay 7–12: 2–3 kaliteli portföy projesi, mülakat hazırlığı, algoritma/veri yapısı temeli, eksikleri tamamlama ve hazır oldukça başvurular. React sonrası mobil denemeleri yapılabilir. Game Dev ve Cybersecurity esnek yan dallardır; tümünü 6 ayda bitirme şartı yok.

## 3. Geliştirilecek site: Personal Master Roadmap Tracker

### Amaç
Kendi domainimde çalışan kişisel bir web uygulaması istiyorum. PDF'deki haritayı yaşayan, düzenlenebilir ve etkileşimli bir to-do/learning tracker haline getirmek istiyorum. Hangi konuyu öğrenmem gerektiğini, neyi tamamladığımı ve sıradaki adımı tek yerden göreyim. Site ilk aşamada sadece benim kullanımım için olacak; sosyal ağ, satış, abonelik veya çok kullanıcılı platform değil.

### Onaylanan editör gereksinimi
- roadmap.sh, kişisel öğrenme haritası için referanstır: kendi dallarımı, konularımı ve aralarındaki bağlantıları kurmak istiyorum.
- Site içinde çalışan bir roadmap editörü gereklidir. Dal, konu ve bağlantı ekleme/düzenleme/silme işlemleri için kod veya dosya değiştirmek zorunda kalmamalıyım. Silme işleminde onay istenmeli; değişiklikler kalıcı olarak saklanmalı.
- Editörün görsel tasarımı Notion'dan ilham almalı: sade düzen, okunabilir tipografi, ferah boşluklar ve dikkat dağıtmayan kontroller. Konulara bağlı metin, not ve görevleri düzenlemek kolay olmalı. Notion'ın tüm özelliklerini kopyalama gereksinimi yok; ayrıntılı yerleşim prototipte netleştirilecek.

### Onaylanan görsel tasarım tercihleri
- Yalnızca koyu tema kullanılacak. Açık tema veya tema değiştirme kontrolü gerekmiyor.
- Arayüz sade ve ferah kalmalı. Ana harita, The Witcher veya Cyberpunk oyunlarındaki gibi bir skill tree hissi vermeli: dallanan gelişim yolları, belirgin beceri düğümleri ve ilerleme durumları. Konu içeriğini düzenleyen bölüm Notion'dan ilham alan sade yapıyı koruyabilir.
- Gamification gereklidir: öğrenme konuları beceri düğümleri olarak gösterilecek ve tamamlanan aşamalar için achievements bulunacak. Başarım kuralları ayrıca netleştirilecek; XP, level veya puan ekonomisi henüz kararlaştırılmadı.
- Arka plan düz ve sıkıcı görünmemeli; ana içerik okunabilir ve ekran sakin kalmalı. İlk görsel deneme için koyu petrol/füme tonları, çok hafif yeşil-turkuaz ışık geçişleri ve ince doku öneriliyor. Arka planın kesin tonu henüz onaylanmadı.
- Ana vurgu için mevcut görsel referans: Jacobs Classic ambalajının ortasından örneklenen yeşil-turkuaz #5AAD8B. Bu kod üreticinin doğrulanmış marka rengi değil, fotoğraftan alınmış yaklaşık dijital referanstır.
- Mercan rengi olarak karşılaştırmadaki 4. seçenek seçildi: #F57576. Çözülmemiş görevler ve Canceled etiketleri için kullanılacak; durumlar yazı veya simgeyle de ayırt edilmeli. 1. seçenek #FF6E5E seçilen son renk değildir.
- Düğmeler gradyanlı olmalı; seçilmiş temel renkler korunmalı. Birincil düğmeler yeşil-turkuaz, iptal düğmeleri seçilen mercan #F57576 ailesinde kalmalı. Geçiş yalnızca aynı rengin daha açık ve daha koyu tonları arasında olmalı; farklı renkler birbirine karıştırılmamalı.
- Yazı karakteri Minecraft tarzı, kare biçimli piksel tipografisi olmalı. Her şey BÜYÜK HARFLE yazılmamalı: menüler, konu adları, görevler, notlar ve düğmeler normal büyük/küçük harf düzenini kullanmalı; büyük harf yalnızca gerekli vurgu noktalarında sınırlı kullanılmalı. Kullanılacak gerçek font dosyası henüz seçilmedi; okunabilirlik ve gereken dil karakterleri uygulama aşamasında doğrulanmalı.
- Giriş animasyonunda İngilizce “Learn. Build. Repeat.” yazısı ve bilgisayar başında klavyede yazan sade bir stickman için tekrarlanan hareket fikri kullanılacak. Görsel yoğunluk düşük tutulmalı; kesin süre ve geçiş ayrıntıları henüz belirlenmedi.

### Diğer MVP özellikleri (önerilen, onaylanacak)
1. Dashboard: toplam ilerleme, alan bazında ilerleme, bugün yapılacaklar, sıradaki görevler ve mevcut öncelik.
2. Roadmap Map: ortak temel düğümleri, Web Frontend, Mobile, ortak Backend, Game Development ve Cybersecurity dalları. Oklar bağımlılıkları göstersin. Web ve Mobile'ın paylaştığı konular bir kez tutulup iki alanda da gösterilsin. Kilitli/önerilen önkoşullar görünür olsun, kullanıcı gerekirse bilinçli şekilde sırayı değiştirebilsin.
3. Checklist: her alan → konu → alt görev. Status: Not started, In progress, Completed, Canceled; checkbox, aç/kapat, düzenle, ekle, sil ve sıralama. Silme işleminde onay iste. İsteğe bağlı konu hedefleri, kaynak bağlantıları, notlar ve GitHub repo linkleri.
4. Planlama: günlük/haftalık görev listesi, hedef tarih (opsiyonel), tahmini süre, öncelik; normal gün/tatil için kapasite ayarı. Geciken görevler görünür olsun ama planı otomatik bozmadan yeniden düzenleyebileyim.
5. Progress: tamamlanan gerçek görevler / toplam aktif görevler. Aynı ortak görev toplamda iki kez sayılmasın. Alt görevi olan konunun ilerlemesi alt görevlerden hesaplansın; boş listede 0 veya 'henüz görev yok' göster. Tamamlama geri alınabilsin. Veriler sayfa yenilense de ve yeniden girişte de korunmalı.
6. Practice log: haftalık çalışma süresi, kendi başıma yazdığım kod/proje çıktıları, AI desteğiyle yapılan çalışmalar ve öğrendiğim konular. Zorunlu ayrıntılı zaman takibi değil, basit kayıt yeterli.
7. Responsive design: desktop ana kullanım için temiz bir roadmap, telefon ve tablet için kaydırılabilir ya da liste görünümü. Klavye ile kullanılabilir kontroller, okunabilir kontrast. UI: Notion’dan ilham alan sade editör tasarımıyla tutarlı bir dashboard; yalnızca koyu tema kullanılacak.
8. Kişisel erişim: internetten yayınlanacağı için düzenleme ve kişisel kayıtlar girişle korunmalı. Public kayıt/üyelik gerekmez. Güvenli auth, HTTPS, server-side erişim kontrolü; secret'ları repoya koyma.
9. Export/backup: roadmap ve görevleri JSON olarak dışa aktarma ve geri yükleme, mümkünse CSV veya PDF dışa aktarma daha sonra. Backup ve restore test edilsin.

## 4. Önerilen teknik mimari (henüz kesin seçim değil)

- Siteyi öğrenme projem olarak kullanmak istiyorum. Başlangıçta HTML/CSS/JS ile küçük prototip yapabiliriz; sonraki sürümü TypeScript + React/Next.js ile ilerletebiliriz. Tüm stack'i öğrenmeden önce bile basit çalışan sürüm oluşturmak önemli.
- MVP için tek Next.js uygulaması ve PostgreSQL uygun bir seçenek. Ayrı Express API'yi yalnızca öğrenme hedefi veya ileride mobil istemci ihtiyacı gerektiriyorsa ekle. Alternatif olarak React frontend + Express backend + PostgreSQL de uygun. Bir mimari seçmeden avantaj/dezavantajlarını kısa karşılaştır.
- Tailwind CSS isteğe bağlı. Basit React state ile başla. Harita için erişilebilir HTML/SVG veya gerekirse React Flow gibi bir kütüphane değerlendir; zorunlu bağımlılık değil.
- Önerilen veri modeli: Area (id, name, priority); Topic (id, title, description, order); AreaTopic (area_id, topic_id); Task (id, topic_id, title, status, priority, estimate, due_date, completed_at); Dependency (prerequisite_topic_id, topic_id); Resource/Note (topic_id veya task_id, url/text); StudyLog (date, minutes, note, practice_type); User (kişisel erişim için). Tarih, id, ilişkiler ve doğrulama için tutarlı kurallar belirle. Bağımlılık döngüsünü önle.
- API gerekiyorsa: roadmap/areas/topics/tasks için CRUD, task status update, study log, progress summary ve export. Kullanıcı verisine server-side erişim kontrolü uygula.
- GitHub repository, README, .env.example, database migrations, başlangıç roadmap seed verisi ve temel testler olsun.
- Domainim mevcut; domain adı, DNS sağlayıcısı, hosting bütçesi ve erişim bilgileri henüz verilmedi. Bunları sadece deployment için gerektiğinde sor. DNS'i değiştirmeden önce planı göster; mevcut domain servislerine zarar verme. Gerçek hosting/domain yapılandırması bu şartnameyle yapılmış sayılmaz.

## 5. Kabul kriterleri

- İlk açılışta PDF'deki dört öğrenme alanı, ortak temel ve ortak backend içerikleri görüntüleniyor.
- Bir görevi tamamlayıp geri alabiliyorum; ilgili alanlar ve toplam ilerleme doğru güncelleniyor, yenileme sonrası korunuyor.
- Aynı ortak konu web ve mobilde iki kez sayılmıyor. Bağımlılıklar doğru görünüyor.
- Site içindeki editörde dal, konu ve bağlantı ekleme/düzenleme/silme çalışıyor; kod veya dosya düzenlemek gerekmiyor. Harita değişiklikleri yenileme sonrası korunuyor.
- Görev ekleme/düzenleme/silme ve günlük/haftalık görünüm çalışıyor. İstenmeyen silme için onay var.
- Telefon ve desktop'ta kullanılabiliyor. Yetkisiz kişi özel notları ve düzenleme işlevlerini kullanamıyor.
- Export/backup verileri kaybolmadan geri yüklenebiliyor. Gerekli testler ve README tamamlanmış.
- Yayın aşamasında seçilen domain üzerinden HTTPS ile açılıyor; bu aşama ancak hosting ve DNS bilgileri onaylandıktan sonra yapılacak.

## 6. Yeni ChatGPT'den çalışma şekli

1. Önce bu bağlamı ve PDF'yi kullanarak anlaşılmış hedefleri kısaca özetle. Bana aynı soruları tekrar sorma.
2. Gereksiz teknolojileri ele, gerekli olanları gerekçelendir. Güncel bir şirket ilanı, fiyat veya platform gereksinimi gerekiyorsa doğrula; doğrulayamazsan açıkça belirt.
3. Önce küçük ve çalışan MVP için sayfa yapısı, kullanıcı akışı, veri modeli ve görev sırası öner. Eksik ama karar için gerekli bilgileri tek tek sor. Önceliğim hız ve öğrenme; karmaşık SaaS özellikleri istemiyorum.
4. Projeyi küçük milestone'lara böl, her milestone sonunda çalışan kod ve test olsun. Bana yalnızca hazır kod verip geçme; öğrenme aşamasında kendi kodumu yazabilmem için açıklama ve ipuçları ver. Gerektiğinde code review yap.
5. Sonraki adımlar: UI prototipi → seed roadmap + checkbox → kalıcı veri → auth → dashboard/planlama → test → deployment. Bu sıralama bir öneridir; basit prototipi geciktirecek ek kapsamı ertele.

Başlangıç talebim: Bu dosyayı ve PDF'yi temel alarak site için en sade MVP mimarisini ve ilk geliştirme aşamasını öner. Henüz siteyi deploy etme; önce proje yapısını ve ilk adımı kesinleştirelim.
