import type { Locale } from '@/i18n/locales'

/**
 * Static, long-form legal copy.
 *
 * Privacy/Terms are pages of prose: keeping them inside `LocaleMessages` would
 * add ~40 very long keys to every locale block for no benefit, so they live here
 * as per-locale documents (the same shape the pages used before, which held a
 * Chinese and an English version inline). Locales without a translation fall
 * back to English — exactly like the previous `v-if="locale === 'zh'"` markup.
 */

export interface LegalSection {
  title: string
  paragraphs: string[]
  list?: string[]
}

export interface LegalDoc {
  effectiveDate: string
  sections: LegalSection[]
}

const PRIVACY_COPY: Partial<Record<Locale, LegalDoc>> = {
  zh: {
    effectiveDate: '生效日期:2026 年 7 月 25 日',
    sections: [
      {
        title: '1. 概述',
        paragraphs: [
          'Exameow(「本应用」)是一款 AI 出题与在线考试工具。本政策说明我们在你使用网页版、桌面端和移动端应用时如何处理数据。我们遵循数据最小化原则:绝大多数数据只保存在你自己的设备上。',
        ],
      },
      {
        title: '2. 存储在你设备上的数据',
        paragraphs: [
          '以下内容仅保存在你设备的浏览器 localStorage / sessionStorage 或应用沙盒中,不会上传到我们的服务器:',
          '你可以随时通过清除浏览器数据或卸载应用删除以上内容。',
        ],
        list: [
          '题库、练习进度与错题记录',
          'AI 算力配置(API 地址与密钥;桌面端/自托管版经 AES-256-GCM 加密存储)',
          '你发起与参与的考试记录、交卷后的成绩与解析',
          '主题、语言等界面偏好及 Cookie 提示的确认状态',
        ],
      },
      {
        title: '3. 考试中转数据(Cloudflare D1)',
        paragraphs: [
          '当你使用「发起考试 / 参加考试」功能时,以下数据会临时存储在我们的 Cloudflare D1 数据库中:',
          '上述数据最多保留 7 天,到期由定时任务自动删除;教师也可以随时在「我的 → 我发起的考试」中主动删除,删除后学生立即无法进入,全部成绩一并清除。学生取题阶段服务器不会下发答案与解析。',
        ],
        list: [
          '教师发布的考试标题、试题内容(含答案)、考试时间与时长设置',
          '学生填写的姓名、作答内容、得分与交卷时间',
        ],
      },
      {
        title: '4. AI 请求',
        paragraphs: [
          '出题、搜题、AI 判分等功能会将你提供的学习材料或题目内容发送给 AI 服务商处理。使用 Cloudflare 免费算力时由 Cloudflare Workers AI 处理;使用自定义配置时,内容直接发送给你自己配置的服务商,我们不经过也不留存这些内容。请避免上传含个人隐私或敏感信息的材料。',
        ],
      },
      {
        title: '5. Cookie 与追踪',
        paragraphs: [
          '我们不使用任何用于广告或追踪的 Cookie,不接入第三方分析或广告服务,不进行跨站追踪。网页仅使用严格必要的本地存储(见第 2 节)。',
        ],
      },
      {
        title: '6. 数据共享',
        paragraphs: ['除以下情形外,我们不与任何第三方共享你的数据:'],
        list: [
          'Cloudflare, Inc.(作为基础设施与 Workers AI 处理方)',
          '你自己配置的 AI 服务商(仅在你主动使用相关功能时)',
          '法律法规要求的情形',
        ],
      },
      {
        title: '7. 你的权利',
        paragraphs: [
          '无论您身处何地(包括欧盟/欧洲经济区、加州等),您都可以:通过清除浏览器数据删除全部本地数据;要求删除考试中转数据(教师可自行删除,学生可联系发起考试的教师删除);就数据处理问题通过 GitHub Issues 与我们联系。',
        ],
      },
      {
        title: '8. 政策变更与联系',
        paragraphs: [
          '本政策如有更新,会在本页面公布并更新生效日期。如有疑问,请通过 GitHub 仓库 Issues 联系我们。',
        ],
      },
    ],
  },
  en: {
    effectiveDate: 'Effective date: July 25, 2026',
    sections: [
      {
        title: '1. Overview',
        paragraphs: [
          'Exameow ("the App") is an AI-powered exam generator and online exam tool. This policy explains how we handle data when you use the web, desktop, and mobile versions. We follow data-minimization principles: the vast majority of your data stays on your own device.',
        ],
      },
      {
        title: '2. Data Stored on Your Device',
        paragraphs: [
          "The following is stored only in your device's localStorage / sessionStorage or app sandbox and is never uploaded to our servers:",
          'You can delete all of the above at any time by clearing your browser data or uninstalling the app.',
        ],
        list: [
          'Question banks, practice progress, and wrong-question records',
          'AI configuration (endpoint and API key; AES-256-GCM encrypted on desktop/self-hosted builds)',
          'Records of exams you launched or joined, including post-submission scores and analyses',
          'UI preferences (theme, language) and cookie-notice acknowledgment',
        ],
      },
      {
        title: '3. Exam Relay Data (Cloudflare D1)',
        paragraphs: [
          'When you use the "Launch Exam / Join Exam" feature, the following is temporarily stored in our Cloudflare D1 database:',
          'This data is retained for at most 7 days and then automatically deleted by a scheduled task. Teachers can also delete an exam at any time via "Mine → My Launched Exams"; deletion immediately blocks access and removes all results. Answers and analyses are never sent to students before submission.',
        ],
        list: [
          'Exam title, question content (including answers), schedule and duration set by the teacher',
          'Student names, answers, scores, and submission times',
        ],
      },
      {
        title: '4. AI Requests',
        paragraphs: [
          'Features such as question generation, search, and AI grading send the study materials or question content you provide to an AI provider. With the Cloudflare free tier, content is processed by Cloudflare Workers AI; with a custom configuration, content goes directly to your own provider — we never relay or retain it. Please avoid uploading materials containing personal or sensitive information.',
        ],
      },
      {
        title: '5. Cookies & Tracking',
        paragraphs: [
          'We do not use advertising or tracking cookies, third-party analytics, or cross-site tracking. The web app only uses strictly-necessary local storage (see Section 2).',
        ],
      },
      {
        title: '6. Data Sharing',
        paragraphs: ['We do not share your data with third parties except:'],
        list: [
          'Cloudflare, Inc. (infrastructure and Workers AI processor)',
          'Your own configured AI provider (only when you actively use AI features)',
          'Where required by law',
        ],
      },
      {
        title: '7. Your Rights',
        paragraphs: [
          'Wherever you are located (including the EU/EEA and California), you may: delete all local data by clearing browser data; request deletion of exam relay data (teachers can delete exams themselves; students may ask the teacher who launched the exam); contact us via GitHub Issues regarding any data processing question.',
        ],
      },
      {
        title: '8. Changes & Contact',
        paragraphs: [
          'If this policy changes, we will post the update on this page with a new effective date. For questions, contact us via GitHub Issues.',
        ],
      },
    ],
  },
  tr: {
    effectiveDate: 'Yürürlük tarihi: 25 Temmuz 2026',
    sections: [
      {
        title: '1. Genel Bakış',
        paragraphs: [
          'Exameow ("Uygulama"), yapay zekâ destekli bir sınav sorusu oluşturucu ve çevrimiçi sınav aracıdır. Bu politika, web, masaüstü ve mobil sürümleri kullandığınızda verileri nasıl işlediğimizi açıklar. Veri minimizasyonu ilkesini izliyoruz: verilerinizin büyük bölümü kendi cihazınızda kalır.',
        ],
      },
      {
        title: '2. Cihazınızda Saklanan Veriler',
        paragraphs: [
          'Aşağıdakiler yalnızca cihazınızın localStorage / sessionStorage alanında veya uygulama kum havuzunda saklanır ve sunucularımıza asla yüklenmez:',
          'Yukarıdakilerin tamamını tarayıcı verilerinizi temizleyerek veya uygulamayı kaldırarak istediğiniz zaman silebilirsiniz.',
        ],
        list: [
          'Soru bankaları, alıştırma ilerlemesi ve yanlış soru kayıtları',
          'AI yapılandırması (adres ve API anahtarı; masaüstü ve kendi sunucunuzdaki sürümlerde AES-256-GCM ile şifrelenir)',
          'Başlattığınız veya katıldığınız sınavların kayıtları, teslim sonrası puanlar ve açıklamalar',
          'Arayüz tercihleri (tema, dil) ve çerez bildirimi onayı',
        ],
      },
      {
        title: '3. Sınav Aktarım Verileri (Cloudflare D1)',
        paragraphs: [
          'Sınav Başlat / Sınava Katıl özelliğini kullandığınızda aşağıdakiler geçici olarak Cloudflare D1 veritabanımızda saklanır:',
          'Bu veriler en fazla 7 gün saklanır ve ardından zamanlanmış bir görevle otomatik silinir. Öğretmenler sınavı "Benim → Başlattığım Sınavlar" bölümünden istedikleri zaman silebilir; silme işlemi erişimi anında kapatır ve tüm sonuçları kaldırır. Cevaplar ve açıklamalar öğrencilere teslimden önce hiçbir zaman gönderilmez.',
        ],
        list: [
          'Öğretmenin belirlediği sınav başlığı, soru içeriği (cevaplar dahil), başlangıç zamanı ve süre ayarları',
          'Öğrencilerin adları, cevapları, puanları ve teslim zamanları',
        ],
      },
      {
        title: '4. AI İstekleri',
        paragraphs: [
          'Soru oluşturma, arama ve AI puanlama gibi özellikler, sağladığınız çalışma materyallerini veya soru içeriğini bir AI sağlayıcısına gönderir. Cloudflare ücretsiz katmanında içerik Cloudflare Workers AI tarafından işlenir; özel yapılandırmada içerik doğrudan kendi sağlayıcınıza gider — aradan geçirmeyiz ve saklamayız. Lütfen kişisel veya hassas bilgi içeren materyalleri yüklemekten kaçının.',
        ],
      },
      {
        title: '5. Çerezler ve İzleme',
        paragraphs: [
          'Reklam veya izleme çerezleri, üçüncü taraf analiz hizmetleri ya da siteler arası izleme kullanmıyoruz. Web uygulaması yalnızca kesinlikle gerekli yerel depolamayı kullanır (bkz. Bölüm 2).',
        ],
      },
      {
        title: '6. Veri Paylaşımı',
        paragraphs: ['Verilerinizi aşağıdaki durumlar dışında üçüncü taraflarla paylaşmayız:'],
        list: [
          'Cloudflare, Inc. (altyapı ve Workers AI işleyicisi olarak)',
          'Kendi yapılandırdığınız AI sağlayıcısı (yalnızca AI özelliklerini etkin olarak kullandığınızda)',
          'Yasaların gerektirdiği durumlar',
        ],
      },
      {
        title: '7. Haklarınız',
        paragraphs: [
          'Nerede olursanız olun (AB/AEA ve Kaliforniya dahil) şunları yapabilirsiniz: tarayıcı verilerini temizleyerek tüm yerel verileri silmek; sınav aktarım verilerinin silinmesini talep etmek (öğretmenler sınavı kendileri silebilir, öğrenciler sınavı başlatan öğretmene başvurabilir); veri işlemeyle ilgili her konuda GitHub Issues üzerinden bize ulaşmak.',
        ],
      },
      {
        title: '8. Değişiklikler ve İletişim',
        paragraphs: [
          'Bu politikada bir değişiklik olursa güncellemeyi yeni bir yürürlük tarihiyle bu sayfada yayınlarız. Sorularınız için GitHub deposundaki Issues üzerinden bize ulaşın.',
        ],
      },
    ],
  },
}

const TERMS_COPY: Partial<Record<Locale, LegalDoc>> = {
  zh: {
    effectiveDate: '生效日期:2026 年 7 月 25 日',
    sections: [
      {
        title: '1. 协议接受',
        paragraphs: [
          '欢迎使用 Exameow(「本服务」)。访问或使用本服务即表示你同意本协议与《隐私政策》。如不同意,请停止使用。',
        ],
      },
      {
        title: '2. 服务说明',
        paragraphs: [
          '本服务是一款开源的 AI 出题与在线考试工具,包含网页版、桌面端、移动端及自托管版本。在线考试功能通过 Cloudflare 中转服务提供,考试数据最多保留 7 天后自动删除。',
        ],
      },
      {
        title: '3. 合理使用',
        paragraphs: [
          '你同意不会利用本服务:',
          '违反上述条款的,我们有权在不事先通知的情况下删除相关内容并限制访问。',
        ],
        list: [
          '存储、发布或分发任何违法违规、侵权、淫秽、暴力、歧视性或含他人隐私的内容',
          '对服务进行逆向攻击、扫描探测、拒绝服务攻击或超额自动化调用',
          '干扰其他用户正常使用,或滥用免费 AI 算力与存储资源',
          '用于任何违反所在国家/地区法律法规的用途',
        ],
      },
      {
        title: '4. 用户内容与责任',
        paragraphs: [
          '你发布的考试内容(含题目、答案)与学生提交的数据由发布者(教师)全权负责。教师应确保对发布内容拥有合法权利,并妥善保管含管理令牌的成绩链接;因链接泄露导致的成绩外泄,责任由教师自行承担。学生应如实作答,教师应对考试结果的使用自行判断。',
        ],
      },
      {
        title: '5. AI 生成内容',
        paragraphs: [
          'AI 生成的题目、解析与评判不保证准确、完整或适用,可能存在错误。请在重要场景使用前人工核对。因信赖 AI 生成内容造成的任何后果,由使用者自行承担。',
        ],
      },
      {
        title: '6. 服务可用性与免责',
        paragraphs: [
          '本服务按「现状」提供,为免费公共服务,不承诺可用性、连续性或数据持久性。在法律允许的最大范围内,项目作者与运营方不对任何直接、间接、附带或后果性损失(包括但不限于数据丢失、利润损失、考试事故)承担责任。',
        ],
      },
      {
        title: '7. 服务变更与终止',
        paragraphs: [
          '我们可能随时修改、暂停或终止部分或全部服务(包括但不限于调整免费额度、下线演示站),恕不另行通知。本协议如有更新,会在本页面公布并更新生效日期,继续使用即视为接受。',
        ],
      },
      {
        title: '8. 联系我们',
        paragraphs: [
          '如对本协议有疑问,或需要举报违规内容,请通过 GitHub 仓库 Issues 与我们联系,核实后我们将及时处理。',
        ],
      },
    ],
  },
  en: {
    effectiveDate: 'Effective date: July 25, 2026',
    sections: [
      {
        title: '1. Acceptance',
        paragraphs: [
          'Welcome to Exameow (the "Service"). By accessing or using the Service you agree to these Terms and our Privacy Policy. If you do not agree, please stop using the Service.',
        ],
      },
      {
        title: '2. The Service',
        paragraphs: [
          'The Service is an open-source AI exam generator and online exam tool, available as web, desktop, mobile, and self-hosted versions. Online exams are relayed through Cloudflare; exam data is retained for at most 7 days and then automatically deleted.',
        ],
      },
      {
        title: '3. Acceptable Use',
        paragraphs: [
          'You agree not to use the Service to:',
          'We may remove content and restrict access without prior notice upon violation.',
        ],
        list: [
          'Store, publish, or distribute unlawful, infringing, obscene, violent, discriminatory, or privacy-invading content',
          'Attack, probe, scan, or overload the Service, or make excessive automated requests',
          'Interfere with other users or abuse free AI and storage resources',
          'Violate any applicable law or regulation',
        ],
      },
      {
        title: '4. User Content & Responsibility',
        paragraphs: [
          "Exam content (questions and answers) published by teachers and data submitted by students are the sole responsibility of the publisher. Teachers must hold lawful rights to published content and keep results links (which contain admin tokens) confidential; leakage resulting from mishandled links is the teacher's own responsibility.",
        ],
      },
      {
        title: '5. AI-Generated Content',
        paragraphs: [
          'AI-generated questions, analyses, and grading are not guaranteed to be accurate, complete, or fit for any purpose and may contain errors. Review them before use in important scenarios. You bear all consequences of relying on AI-generated content.',
        ],
      },
      {
        title: '6. Availability & Disclaimer',
        paragraphs: [
          'The Service is provided "as is" as a free public service, with no guarantee of availability, continuity, or data persistence. To the maximum extent permitted by law, the authors and operators accept no liability for any direct, indirect, incidental, or consequential damages (including data loss, lost profits, or exam incidents).',
        ],
      },
      {
        title: '7. Changes & Termination',
        paragraphs: [
          'We may modify, suspend, or terminate any part of the Service at any time without notice (including free quotas or the demo site). Updates to these Terms will be posted on this page with a new effective date; continued use constitutes acceptance.',
        ],
      },
      {
        title: '8. Contact',
        paragraphs: [
          'For questions about these Terms or to report abusive content, contact us via GitHub Issues and we will handle it promptly.',
        ],
      },
    ],
  },
  tr: {
    effectiveDate: 'Yürürlük tarihi: 25 Temmuz 2026',
    sections: [
      {
        title: '1. Kabul',
        paragraphs: [
          'Exameow\'a ("Hizmet") hoş geldiniz. Hizmete erişerek veya onu kullanarak bu Koşulları ve Gizlilik Politikamızı kabul etmiş olursunuz. Kabul etmiyorsanız lütfen Hizmeti kullanmayı bırakın.',
        ],
      },
      {
        title: '2. Hizmet',
        paragraphs: [
          'Hizmet, açık kaynaklı bir AI sınav sorusu oluşturucu ve çevrimiçi sınav aracıdır; web, masaüstü, mobil ve kendi sunucunuzda barındırılan sürümler halinde sunulur. Çevrimiçi sınavlar Cloudflare üzerinden aktarılır; sınav verileri en fazla 7 gün saklanır ve ardından otomatik olarak silinir.',
        ],
      },
      {
        title: '3. Kabul Edilebilir Kullanım',
        paragraphs: [
          'Hizmeti aşağıdaki amaçlarla kullanmamayı kabul edersiniz:',
          'İhlal durumunda önceden bildirimde bulunmaksızın içeriği kaldırabilir ve erişimi kısıtlayabiliriz.',
        ],
        list: [
          'Yasa dışı, hak ihlali içeren, müstehcen, şiddet içeren, ayrımcı veya başkalarının gizliliğini ihlal eden içerik saklamak, yayınlamak ya da dağıtmak',
          'Hizmete saldırmak, sızma testi yapmak, taramak veya aşırı yük bindirmek, aşırı otomatik istek göndermek',
          'Diğer kullanıcıları rahatsız etmek veya ücretsiz AI ve depolama kaynaklarını kötüye kullanmak',
          'Yürürlükteki herhangi bir yasa veya düzenlemeyi ihlal etmek',
        ],
      },
      {
        title: '4. Kullanıcı İçeriği ve Sorumluluk',
        paragraphs: [
          'Öğretmenler tarafından yayınlanan sınav içeriği (sorular ve cevaplar) ile öğrencilerin gönderdiği veriler münhasıran yayıncının sorumluluğundadır. Öğretmenler yayınladıkları içerik üzerinde yasal haklara sahip olmalı ve yönetici jetonu içeren sonuç bağlantılarını gizli tutmalıdır; bağlantıların hatalı paylaşılmasından doğan sızıntı öğretmenin kendi sorumluluğundadır.',
        ],
      },
      {
        title: '5. AI Tarafından Oluşturulan İçerik',
        paragraphs: [
          'AI tarafından oluşturulan sorular, açıklamalar ve puanlamaların doğru, eksiksiz veya herhangi bir amaca uygun olduğu garanti edilmez ve hata içerebilir. Önemli durumlarda kullanmadan önce gözden geçirin. AI içeriğine güvenmenin tüm sonuçları kullanıcıya aittir.',
        ],
      },
      {
        title: '6. Kullanılabilirlik ve Sorumluluk Reddi',
        paragraphs: [
          'Hizmet, ücretsiz bir kamu hizmeti olarak "olduğu gibi" sunulur; kullanılabilirlik, süreklilik veya veri kalıcılığı garantisi verilmez. Yasaların izin verdiği azami ölçüde, proje yazarları ve işletmecileri doğrudan, dolaylı, arızi veya sonuç olarak doğan hiçbir zarardan (veri kaybı, kâr kaybı veya sınav olayları dahil) sorumlu tutulamaz.',
        ],
      },
      {
        title: '7. Değişiklikler ve Fesih',
        paragraphs: [
          'Hizmetin herhangi bir bölümünü (ücretsiz kotalar veya demo sitesi dahil) önceden bildirimde bulunmaksızın istediğimiz zaman değiştirebilir, askıya alabilir veya sonlandırabiliriz. Bu Koşullardaki güncellemeler yeni bir yürürlük tarihiyle bu sayfada yayınlanır; kullanmaya devam etmek kabul anlamına gelir.',
        ],
      },
      {
        title: '8. İletişim',
        paragraphs: [
          'Bu Koşullarla ilgili sorular veya kötüye kullanım bildirimleri için GitHub deposundaki Issues üzerinden bize ulaşın; en kısa sürede ilgileniriz.',
        ],
      },
    ],
  },
}

function pick(copy: Partial<Record<Locale, LegalDoc>>, locale: Locale): LegalDoc {
  return copy[locale] ?? copy.en!
}

export function privacyDoc(locale: Locale): LegalDoc {
  return pick(PRIVACY_COPY, locale)
}

export function termsDoc(locale: Locale): LegalDoc {
  return pick(TERMS_COPY, locale)
}
