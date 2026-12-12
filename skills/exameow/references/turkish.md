# Türkçe kullanım (dil kodu `tr`)

Kullanıcı Türkçe konuşuyorsa **Türkçe yanıt ver** ve varsayılan olarak **Türkçe soru üret**.
Arayüz dili ile soru dili birbirinden bağımsızdır: kullanıcı arayüzü İngilizce kullanıyor
olsa bile Türkçe soru isteyebilir.

## Dil kodunu nereye yazacaksın

| Araç | Alan | Değer |
| --- | --- | --- |
| `generate_exam` | `params.language` | `tr` (veya `tr-TR`) |
| `answer_question` | `language` | `tr` |
| `judge_answer` | `language` | `tr` |
| `explain_question` | `language` | `tr` |

Bu alanlar serbest metindir; `Turkish` veya `Türkçe` yazmak da çalışır, ancak `tr`
en nettir. Alanı hiç göndermezsen varsayılan `zh-CN` olur, yani **Türkçe istiyorsan
açıkça `tr` gönder**.

```bash
exameow call generate_exam --json '{
  "source": { "path": "/abs/notlar.pdf" },
  "params": {
    "question_types": ["single_choice", "true_false"],
    "type_counts": { "single_choice": 10, "true_false": 5 },
    "difficulty": "medium",
    "language": "tr",
    "topic_filter": "Üçüncü bölüm",
    "auto_chapter": true
  },
  "save_to_bank": true,
  "bank_name": "Matematik · 3. bölüm"
}'
```

## Soru üretirken

- **Dil kodunu her zaman gönder** (`language: "tr"`). Kullanıcı "Türkçe soru üret"
  dediğinde parametreyi tahmin etme, açıkça yaz.
- **Türkçe kalite kuralları** uygulamada devreye girer: doğal ve akıcı Türkçe, açık
  olumsuzlama ("Aşağıdakilerden hangisi yanlıştır?"), seçeneklerin soru köküyle
  kişi/sayı/hâl eki uyumu, birbirine denk ve makul çeldiriciler. Bunları ayrıca
  `custom_prompt` ile tekrar etmene gerek yok.
- **`answer` alanını kanonik tut**: seçmeli sorularda seçenek harfleri (`B`, `A,C`),
  doğru/yanlışta `True` / `False`, boşluk doldurmada yazılacak kelime. Soru kökü,
  seçenekler ve açıklama Türkçe olabilir; puanlama bu kanonik değerlere bakar.
- **`topic_filter`** ve `bank_name` alanlarına Türkçe metin yazabilirsin; UTF-8
  olduğu için `ı`, `ş`, `ğ`, `İ` karakterleri bozulmaz.
- Uzun Türkçe belgelerde partileme aynı kurallarla çalışır; bölüm başlıkları Türkçe
  olsa da `parse_document` metni olduğu gibi döndürür.

## Terimler

| Türkçe | Kod / İngilizce |
| --- | --- |
| Tek doğru seçmeli | `single_choice` |
| Çoktan seçmeli | `multi_choice` |
| Doğru/Yanlış | `true_false` |
| Boşluk doldurma | `fill_blank` |
| Kısa yanıt | `short_answer` |
| Kolay / Orta / Zor | `easy` / `medium` / `hard` |
| Soru kökü | `stem` |
| Seçenek | `options` |
| Doğru cevap | `answer` |
| Açıklama | `analysis` |
| Bölüm | `chapter` |

Kullanıcı "test sorusu", "çoktan seçmeli", "klasik soru" gibi günlük terimler
kullanabilir: "klasik soru" genellikle kısa yanıt, "boşluk doldurma" ise `fill_blank`
demektir. Emin değilsen sor.

## Konuşma ve ders anlatımı

- Kullanıcıya **Türkçe** hitap et; soru kökünü ve seçenekleri olduğu gibi aktar.
- Cevabı **asla önceden söyleme**; `submit_answer` dönüşündeki `correct_answer` ve
  `analysis` ile puanla, açıkla, soruları yanıtla.
- `explain_question` çağrısında `language: "tr"` ver; açıklama da Türkçe gelir.
- Türkçe yazımda `İ`/`ı` ayrımına dikkat et (ör. "İstanbul", "ısı"), kısaltma ve
  formülleri olduğu gibi koru.

## Yapmaman gerekenler

- Türkçe metni ASCII'ye çevirme (`ogrenci` gibi) — dosya adlarında, banka adlarında
  ve `topic_filter` içinde Türkçe karakterleri olduğu gibi bırak.
- `language` alanını atlayıp varsayılan `zh-CN` ile Çince soru üretme.
- Dışa aktarmada başlık dilini karıştırma: `export_questions` çağrısında `locale`
  alanı başlık/tür etiketlerini belirler (`tr` desteklenir); soru metinleri her
  durumda olduğu gibi kalır.
