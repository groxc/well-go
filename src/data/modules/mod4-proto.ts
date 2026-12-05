import type { CourseModule, CourseTask } from "@/types/course";

export const mod4Proto: CourseModule = {
  slug: "protobuf-contracts",
  order: 4,
  title: "Protocol Buffers (.proto): Контракты, Wire Format и Эволюция",
  shortTitle: "Protobuf (.proto)",
  subtitle: "Как устроен бинарный формат, oneof, Timestamp, FieldMask, reserved и генерация через buf",
  description:
    "Прежде чем поднимать gRPC-сервер, нужно научиться проектировать неубиваемые `.proto`-контракты. Разберём, почему номера полей важнее их имён, как работает Varint и wire types, зачем нужен `UNSPECIFIED = 0`, как эволюционировать API без поломки старых клиентов и как настроить `buf.gen.yaml`.",
  accent: "amber",
  icon: "file-code",
  estimatedHours: "2–3 часа",
  skills: [
    "proto3 syntax & go_package",
    "Field tags & Wire Format",
    "oneof, repeated, map<K,V>",
    "Timestamp & FieldMask",
    "Backward compatibility & reserved",
    "buf.gen.yaml & protoc",
  ],
  theory: [
    {
      id: "proto-wire-and-types",
      title: "Protobuf под капотом: Теги, Varint и Правила proto3",
      badge: "Wire Format",
      levelTag: "Internals",
      summary:
        "В отличие от JSON, Protobuf не передаёт имена полей по сети! Каждое поле кодируется парой `(field_number << 3) | wire_type` + бинарное значение.",
      paragraphs: [
        "Номера полей **1..15** кодируются всего **1 байтом** (вместе с типом!), а номера 16..2047 — уже 2 байтами. Поэтому ставь самые частые поля в диапазон 1..15. И помни: переименовать поле в `.proto` можно безопасно, а вот **поменять номер поля** — это фатальный breaking change!",
        "В `proto3` скалярные поля имеют дефолтные значения (`0`, `\"\"`, `false`) и НЕ сериализуются на проводе, если равны нулю. Чтобы отличить «клиент передал `0`» от «клиент не передал поле» (например, при `PATCH`), используй `optional` (генерирует `*int64` в Go) или `google.protobuf.FieldMask`!",
        "Ключевые правила хорошего контракта: 1) Каждый `enum` ОБЯЗАН начинаться с `..._UNSPECIFIED = 0` (иначе при неинициализированном поле клиент молча получит первый реальный статус, например `PAID = 0` — катастрофа!); 2) Деньги НИКОГДА не хранятся в `float`/`double` — только `int64 amount_minor` + `string currency` (ISO 4217); 3) Для взаимоисключающих вариантов (карта / СБП / крипто) используй `oneof`.",
      ],
      codeExample: {
        filename: "order_v1.proto",
        language: "protobuf",
        code: `syntax = "proto3";

package billing.v1;

option go_package = "github.com/acme/billing/gen/billing/v1;billingv1";

import "google/protobuf/timestamp.proto";

enum OrderStatus {
  ORDER_STATUS_UNSPECIFIED = 0;
  ORDER_STATUS_PENDING = 1;
  ORDER_STATUS_PAID = 2;
  ORDER_STATUS_CANCELED = 3;
}

message Money {
  int64 amount_minor = 1; // копейки / центы (никогда float!)
  string currency = 2;    // "RUB", "USD"
}

message Order {
  string id = 1;
  Money total = 2;
  OrderStatus status = 3;
  google.protobuf.Timestamp created_at = 4;
  map<string, string> metadata = 5;

  // Удалённое поле legacy_card_num (было под номером 6)
  reserved 6;
  reserved "legacy_card_num";
}`,
        caption: "Эталонный proto3 контракт с go_package, UNSPECIFIED=0, Money в int64 и reserved",
      },
    },
    {
      id: "proto-evolution-buf",
      title: "Эволюция контрактов (Breaking Changes) и Генерация через buf",
      badge: "Tooling",
      levelTag: "Production",
      summary:
        "Микросервисы деплоятся независимо: старые клиенты и новые серверы живут одновременно. Учимся эволюционировать `.proto` безопасно и генерировать Go-код одной командой `buf generate`.",
      paragraphs: [
        "**Никогда не переиспользуй номер удалённого поля!** Если в v1 поле `3` было `string phone`, ты его удалил, а через полгода повесил на номер `3` поле `int64 balance`, старые клиенты пришлют строку байтов туда, где сервер ждёт varint — парсер упадёт или прочитает мусор. Всегда фиксируй удалённые теги и имена через `reserved 3;` и `reserved \"phone\";`.",
        "Сегодня вместо громоздких bash-команд с `protoc -I ... --go_out=... --go-grpc_out=...` почти везде используют **`buf`**: `buf lint` проверяет стайлгайд (версионирование пакета `v1`, суффиксы `Request`/`Response`, `UNSPECIFIED = 0`), `buf breaking` не даёт смержить ломающие изменения в CI, а `buf generate` по файлу `buf.gen.yaml` генерирует `*.pb.go` и `*_grpc.pb.go`.",
        "В `service` блоке gRPC поддерживаются 4 сигнатуры RPC: Unary `rpc Get(Req) returns (Resp)`, Server Streaming `rpc Watch(Req) returns (stream Event)`, Client Streaming `rpc Upload(stream Chunk) returns (Summary)` и Bidirectional `rpc Chat(stream Msg) returns (stream Msg)`.",
      ],
      comparisonTable: {
        headers: ["Изменение в .proto", "Безопасно?", "Почему"],
        rows: [
          ["Добавить новое поле с новым номером", "Да", "Старые клиенты игнорируют незнакомые теги"],
          ["Удалить поле и добавить `reserved N`", "Да", "Никто случайно не займёт старый тег"],
          ["Поменять номер поля (`1` → `2`)", "НЕТ (Breaking!)", "На проводе передаются номера, не имена"],
          ["Сменить `int32` на `string` на том же теге", "НЕТ (Breaking!)", "Разные wire types (Varint vs Length-delimited)"],
          ["Сменить `int32` на `int64` на том же теге", "Частично (varint)", "Один wire type, но возможна потеря старших бит в 32-bit"],
        ],
      },
    },
  ],
};

export const mod4Tasks: CourseTask[] = [
  {
    id: "m4-proto-payment-gateway",
    moduleSlug: "protobuf-contracts",
    order: 1,
    title: "Спроектируй .proto для Платёжного Шлюза",
    subtitle: "proto3, go_package, enum с UNSPECIFIED = 0, oneof, Timestamp, map и PaymentService",
    difficulty: "middle",
    xp: 160,
    estimatedMinutes: 15,
    levelBadge: "Proto3",
    tags: ["protobuf", "oneof", "enum", "Timestamp", "gRPC-contract"],
    kind: "proto-check",
    scenario:
      "Команда финтеха запускает новый gRPC-сервис `PaymentService`. Напиши чистый `payment.proto` версии `payments.v1`, который описывает платёж с взаимоисключающими методами оплаты (`oneof payment_method`: карта или СБП), статусом `PaymentStatus`, суммой в целых минорных единицах (`int64`), метаданными `map<string, string>` и двумя Unary RPC (`CreatePayment`, `GetPayment`).",
    requirements: [
      "Укажи `syntax = \"proto3\";`, `package payments.v1;` и `option go_package = ...;`.",
      "Импортируй `google/protobuf/timestamp.proto` и используй `google.protobuf.Timestamp created_at` в сообщении `Payment`.",
      "Определи `enum PaymentStatus` с обязательным `PAYMENT_STATUS_UNSPECIFIED = 0;` и минимум двумя реальными статусами (например `PENDING`, `SUCCEEDED`, `FAILED`).",
      "В `CreatePaymentRequest` добавь `int64 amount_minor`, `string currency`, `map<string, string> metadata` и `oneof payment_method` (с вариантами `CardPayment card` и `SbpPayment sbp`).",
      "Определи `service PaymentService` с RPC `CreatePayment(CreatePaymentRequest) returns (CreatePaymentResponse)` и `GetPayment(GetPaymentRequest) returns (GetPaymentResponse)`.",
    ],
    entryFile: "payment.proto",
    language: "protobuf",
    starterCode: `syntax = "proto3";

package payments.v1;

// TODO: добавь option go_package и import "google/protobuf/timestamp.proto"

// TODO: определи enum PaymentStatus (начни с PAYMENT_STATUS_UNSPECIFIED = 0)

message CardPayment {
  string card_token = 1;
}

message SbpPayment {
  string phone = 1;
  string bank_id = 2;
}

message Payment {
  string id = 1;
  int64 amount_minor = 2;
  string currency = 3;
  // TODO: добавь status, created_at (Timestamp), metadata (map)
}

message CreatePaymentRequest {
  string idempotency_key = 1;
  int64 amount_minor = 2;
  string currency = 3;
  // TODO: добавь map<string, string> metadata и oneof payment_method (CardPayment / SbpPayment)
}

message CreatePaymentResponse {
  Payment payment = 1;
}

message GetPaymentRequest {
  string id = 1;
}

message GetPaymentResponse {
  Payment payment = 1;
}

// TODO: определи service PaymentService с CreatePayment и GetPayment
`,
    staticChecks: [
      {
        id: "syntax-pkg",
        name: "syntax = proto3, package payments.v1 и go_package",
        description: "Объявлены syntax, версионированный package и option go_package",
        mustMatch: [
          "syntax\\s*=\\s*\"proto3\"\\s*;",
          "package\\s+payments\\.v1\\s*;",
          "option\\s+go_package\\s*=\\s*\"[^\"]+\"\\s*;",
        ],
        failureHint: "Проверь наличие syntax = \"proto3\";, package payments.v1; и option go_package = \"...\";",
      },
      {
        id: "timestamp",
        name: "Импорт и использование google.protobuf.Timestamp",
        description: "Корректно подключён Well-Known Type Timestamp",
        mustMatch: [
          "import\\s+\"google/protobuf/timestamp\\.proto\"\\s*;",
          "google\\.protobuf\\.Timestamp\\s+created_at\\s*=\\s*\\d+\\s*;",
        ],
        failureHint: "Импортируй \"google/protobuf/timestamp.proto\" и добавь поле google.protobuf.Timestamp created_at = N;",
      },
      {
        id: "enum-unspecified",
        name: "enum PaymentStatus с UNSPECIFIED = 0",
        description: "Нулевое значение enum зарезервировано под UNSPECIFIED",
        mustMatch: [
          "enum\\s+PaymentStatus\\s*\\{[^}]*PAYMENT_STATUS_UNSPECIFIED\\s*=\\s*0\\s*;",
        ],
        failureHint: "Определи enum PaymentStatus с первым значением PAYMENT_STATUS_UNSPECIFIED = 0;",
      },
      {
        id: "oneof-map",
        name: "oneof payment_method и map<string, string> metadata",
        description: "Используются oneof для способа оплаты и map для метаданных",
        mustMatch: [
          "oneof\\s+payment_method\\s*\\{[^}]*CardPayment[^}]*SbpPayment",
          "map\\s*<\\s*string\\s*,\\s*string\\s*>\\s+metadata\\s*=\\s*\\d+\\s*;",
        ],
        failureHint: "Добавь oneof payment_method { CardPayment card = ...; SbpPayment sbp = ...; } и map<string, string> metadata",
      },
      {
        id: "no-float-money",
        name: "Деньги в int64 (без float/double)",
        description: "Нет использования float/double для сумм",
        mustNotMatch: ["\\b(float|double)\\s+amount"],
        failureHint: "Никогда не используй float/double для денег — оставь int64 amount_minor!",
      },
      {
        id: "service-rpcs",
        name: "service PaymentService с CreatePayment и GetPayment",
        description: "Определён gRPC сервис с обоими Unary RPC",
        mustMatch: [
          "service\\s+PaymentService\\s*\\{",
          "rpc\\s+CreatePayment\\s*\\(\\s*CreatePaymentRequest\\s*\\)\\s*returns\\s*\\(\\s*CreatePaymentResponse\\s*\\)",
          "rpc\\s+GetPayment\\s*\\(\\s*GetPaymentRequest\\s*\\)\\s*returns\\s*\\(\\s*GetPaymentResponse\\s*\\)",
        ],
        failureHint: "Добавь service PaymentService с rpc CreatePayment(...) и rpc GetPayment(...);",
      },
    ],
    hints: [
      {
        level: 1,
        title: "go_package и импорт Timestamp",
        content:
          "В шапке после `package payments.v1;` добавь:\n`option go_package = \"github.com/acme/payments/gen/payments/v1;paymentsv1\";`\n`import \"google/protobuf/timestamp.proto\";`",
      },
      {
        level: 2,
        title: "Синтаксис oneof",
        content:
          "Внутри `CreatePaymentRequest` напиши блок:\n`oneof payment_method { CardPayment card = 5; SbpPayment sbp = 6; }` — обрати внимание, номера полей внутри `oneof` делят общее пространство номеров с остальными полями сообщения!",
      },
      {
        level: 3,
        title: "Блок service PaymentService",
        content: "В конце файла опиши сервис с двумя RPC методами.",
        codeSnippet: `service PaymentService {
  rpc CreatePayment(CreatePaymentRequest) returns (CreatePaymentResponse);
  rpc GetPayment(GetPaymentRequest) returns (GetPaymentResponse);
}`,
      },
    ],
    solutionCode: `syntax = "proto3";

package payments.v1;

option go_package = "github.com/acme/payments/gen/payments/v1;paymentsv1";

import "google/protobuf/timestamp.proto";

enum PaymentStatus {
  PAYMENT_STATUS_UNSPECIFIED = 0;
  PAYMENT_STATUS_PENDING = 1;
  PAYMENT_STATUS_SUCCEEDED = 2;
  PAYMENT_STATUS_FAILED = 3;
}

message CardPayment {
  string card_token = 1;
}

message SbpPayment {
  string phone = 1;
  string bank_id = 2;
}

message Payment {
  string id = 1;
  int64 amount_minor = 2;
  string currency = 3;
  PaymentStatus status = 4;
  google.protobuf.Timestamp created_at = 5;
  map<string, string> metadata = 6;
}

message CreatePaymentRequest {
  string idempotency_key = 1;
  int64 amount_minor = 2;
  string currency = 3;
  map<string, string> metadata = 4;
  oneof payment_method {
    CardPayment card = 5;
    SbpPayment sbp = 6;
  }
}

message CreatePaymentResponse {
  Payment payment = 1;
}

message GetPaymentRequest {
  string id = 1;
}

message GetPaymentResponse {
  Payment payment = 1;
}

service PaymentService {
  rpc CreatePayment(CreatePaymentRequest) returns (CreatePaymentResponse);
  rpc GetPayment(GetPaymentRequest) returns (GetPaymentResponse);
}
`,
    solutionExplanation:
      "Контракт соответствует стандартам `buf lint`: версионированный пакет `payments.v1`, `UNSPECIFIED = 0`, целочисленные деньги, `oneof` для полиморфного метода оплаты и `Timestamp`.",
  },
  {
    id: "m4-proto-breaking-audit",
    moduleSlug: "protobuf-contracts",
    order: 2,
    title: "Breaking Change Audit: Спаси v1 → v2 миграцию",
    subtitle: "Исправь опасные правки схемы: верни теги, добавь reserved и убери float для денег",
    difficulty: "middle-plus",
    xp: 170,
    estimatedMinutes: 14,
    levelBadge: "Compatibility",
    tags: ["protobuf", "reserved", "breaking-changes", "code-review"],
    kind: "proto-check",
    scenario:
      "Разработчик открыл PR с правками в `user_wallet.proto` (открой вкладку `v1_reference.proto`, чтобы увидеть, что уже работает в продакшне!). В новом PR он: 1) удалил поле `legacy_pin = 3` и **переиспользовал номер 3** для нового поля `tier` (катастрофа!); 2) поменял номер `balance_minor` с `2` на `4`; 3) добавил `float cashback` вместо `int64`. Почини PR, сохранив 100% обратную совместимость с v1!",
    requirements: [
      "Верни полям из v1 их оригинальные номера: `string user_id = 1;` и `int64 balance_minor = 2;`.",
      "Зарезервируй удалённый тег `3` и имя `\"legacy_pin\"` через `reserved 3;` и `reserved \"legacy_pin\";`.",
      "Выдай новому полю `string tier` свободный номер (`4` или выше, НЕ `3`!).",
      "Замени `float cashback` на `int64 cashback_minor` с новым свободным номером (`5` или выше).",
      "Оставь `optional string promo_tag` (для presence tracking) на свободном номере (`6` или выше).",
    ],
    entryFile: "wallet_v2.proto",
    language: "protobuf",
    referenceFiles: [
      {
        name: "v1_reference.proto",
        language: "protobuf",
        readOnly: true,
        content: `// Версия v1, которая УЖЕ крутится в продакшне на 500k клиентах!
syntax = "proto3";
package wallet.v1;

message Wallet {
  string user_id = 1;
  int64 balance_minor = 2;
  string legacy_pin = 3; // хотим удалить в v2
}
`,
      },
    ],
    starterCode: `syntax = "proto3";

package wallet.v1;

option go_package = "github.com/acme/wallet/gen/wallet/v1;walletv1";

// ОПАСНЫЙ PR! Исправь все breaking changes относительно v1_reference.proto
message Wallet {
  string user_id = 1;
  string tier = 3;          // БАГ: занял удалённый тег legacy_pin = 3!
  int64 balance_minor = 4;  // БАГ: в v1 был номер 2!
  float cashback = 5;       // БАГ: float для денег!
  optional string promo_tag = 6;
}
`,
    staticChecks: [
      {
        id: "preserve-v1-tags",
        name: "Сохранены оригинальные теги v1 (user_id=1, balance_minor=2)",
        description: "Теги существующих полей не изменены",
        mustMatch: [
          "string\\s+user_id\\s*=\\s*1\\s*;",
          "int64\\s+balance_minor\\s*=\\s*2\\s*;",
        ],
        failureHint: "Верни user_id = 1 и balance_minor = 2 — изменение номера поля ломает бинарную совместимость!",
      },
      {
        id: "reserved-3",
        name: "Тег 3 и имя \"legacy_pin\" защищены через reserved",
        description: "Удалённое поле зарезервировано",
        mustMatch: [
          "reserved\\s+[^;]*\\b3\\b[^;]*;",
          "reserved\\s+[^;]*\"legacy_pin\"[^;]*;",
        ],
        failureHint: "Добавь `reserved 3;` и `reserved \"legacy_pin\";` внутри message Wallet",
      },
      {
        id: "new-fields-safe",
        name: "Новые поля tier и int64 cashback_minor на свободных тегах (>= 4)",
        description: "Новые поля получили свободные номера, деньги в int64",
        mustMatch: [
          "string\\s+tier\\s*=\\s*([4-9]|[1-9]\\d+)\\s*;",
          "int64\\s+cashback_minor\\s*=\\s*([4-9]|[1-9]\\d+)\\s*;",
          "optional\\s+string\\s+promo_tag\\s*=\\s*([4-9]|[1-9]\\d+)\\s*;",
        ],
        mustNotMatch: ["\\b(float|double)\\s+cashback"],
        failureHint: "Перенеси tier на тег >= 4 и замени float cashback на int64 cashback_minor = 5;",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Закон Protobuf",
        content:
          "Посмотри вкладку `v1_reference.proto`: `user_id` был `1`, `balance_minor` был `2`, `legacy_pin` был `3`. Значит `1` и `2` трогать нельзя, а `3` нужно отправить в `reserved`!",
      },
      {
        level: 2,
        title: "Синтаксис reserved",
        content:
          "В Protobuf номера и имена резервируются в РАЗНЫХ инструкциях `reserved` (нельзя смешивать в одной): `reserved 3;` и `reserved \"legacy_pin\";`.",
      },
      {
        level: 3,
        title: "Новые номера полей",
        content:
          "Поставь `string tier = 4;`, `int64 cashback_minor = 5;` и `optional string promo_tag = 6;`.",
      },
    ],
    solutionCode: `syntax = "proto3";

package wallet.v1;

option go_package = "github.com/acme/wallet/gen/wallet/v1;walletv1";

message Wallet {
  string user_id = 1;
  int64 balance_minor = 2;

  reserved 3;
  reserved "legacy_pin";

  string tier = 4;
  int64 cashback_minor = 5;
  optional string promo_tag = 6;
}
`,
    solutionExplanation:
      "Старые клиенты v1 продолжат корректно читать `user_id` (1) и `balance_minor` (2), молча проигнорируют новые теги 4..6, а `reserved 3` гарантирует, что компилятор `protoc`/`buf` навсегда запретит переиспользовать тег 3.",
  },
  {
    id: "m4-proto-streaming-fieldmask",
    moduleSlug: "protobuf-contracts",
    order: 3,
    title: "Streaming & FieldMask для Доставки (CourierService)",
    subtitle: "Все 4 типа gRPC RPC (Unary, Client/Server/Bidi Stream) и частичное обновление через FieldMask",
    difficulty: "middle-plus",
    xp: 180,
    estimatedMinutes: 15,
    levelBadge: "Streaming + Mask",
    tags: ["protobuf", "streaming", "FieldMask", "grpc"],
    kind: "proto-check",
    scenario:
      "Проектируем контракт для real-time трекинга курьеров `CourierService`. Нам нужны: 1) частичное обновление профиля курьера через `google.protobuf.FieldMask`; 2) Client Streaming `UploadLocations` (курьер шлёт поток GPS-координат → в конце получает `UploadSummary`); 3) Server Streaming `WatchDelivery` (клиент подписывается на обновления статуса заказа); 4) Bidirectional Streaming `DispatchChat` (чат курьера с диспетчером).",
    requirements: [
      "Импортируй `google/protobuf/field_mask.proto`.",
      "В `UpdateCourierRequest` добавь поля `Courier courier` и `google.protobuf.FieldMask update_mask`.",
      "В `service CourierService` объяви 4 метода:",
      "— Unary: `rpc UpdateCourier(UpdateCourierRequest) returns (Courier);`",
      "— Client Streaming: `rpc UploadLocations(stream LocationPoint) returns (UploadSummary);`",
      "— Server Streaming: `rpc WatchDelivery(WatchDeliveryRequest) returns (stream DeliveryEvent);`",
      "— Bidirectional Streaming: `rpc DispatchChat(stream ChatMessage) returns (stream ChatMessage);`",
    ],
    entryFile: "courier.proto",
    language: "protobuf",
    starterCode: `syntax = "proto3";

package delivery.v1;

option go_package = "github.com/acme/delivery/gen/delivery/v1;deliveryv1";

// TODO: импортируй google/protobuf/field_mask.proto

message Courier {
  string id = 1;
  string name = 2;
  string vehicle = 3;
  bool active = 4;
}

message UpdateCourierRequest {
  Courier courier = 1;
  // TODO: добавь google.protobuf.FieldMask update_mask = 2;
}

message LocationPoint {
  string courier_id = 1;
  double lat = 2;
  double lng = 3;
}

message UploadSummary {
  int32 points_received = 1;
}

message WatchDeliveryRequest {
  string order_id = 1;
}

message DeliveryEvent {
  string order_id = 1;
  string status = 2;
}

message ChatMessage {
  string sender_id = 1;
  string text = 2;
}

service CourierService {
  // TODO: опиши все 4 типа RPC (Unary, Client Stream, Server Stream, Bidi Stream)
}
`,
    staticChecks: [
      {
        id: "fieldmask",
        name: "Импорт и поле google.protobuf.FieldMask update_mask",
        description: "FieldMask используется для частичного обновления (PATCH)",
        mustMatch: [
          "import\\s+\"google/protobuf/field_mask\\.proto\"\\s*;",
          "google\\.protobuf\\.FieldMask\\s+update_mask\\s*=\\s*\\d+\\s*;",
        ],
        failureHint: "Импортируй \"google/protobuf/field_mask.proto\" и добавь `google.protobuf.FieldMask update_mask = 2;`",
      },
      {
        id: "unary",
        name: "Unary RPC: UpdateCourier",
        description: "Объявлен Unary метод UpdateCourier",
        mustMatch: ["rpc\\s+UpdateCourier\\s*\\(\\s*UpdateCourierRequest\\s*\\)\\s*returns\\s*\\(\\s*Courier\\s*\\)\\s*;"],
        failureHint: "Добавь `rpc UpdateCourier(UpdateCourierRequest) returns (Courier);`",
      },
      {
        id: "client-stream",
        name: "Client Streaming RPC: UploadLocations",
        description: "Клиент отправляет поток LocationPoint",
        mustMatch: ["rpc\\s+UploadLocations\\s*\\(\\s*stream\\s+LocationPoint\\s*\\)\\s*returns\\s*\\(\\s*UploadSummary\\s*\\)\\s*;"],
        failureHint: "Добавь `rpc UploadLocations(stream LocationPoint) returns (UploadSummary);`",
      },
      {
        id: "server-stream",
        name: "Server Streaming RPC: WatchDelivery",
        description: "Сервер отдаёт поток DeliveryEvent",
        mustMatch: ["rpc\\s+WatchDelivery\\s*\\(\\s*WatchDeliveryRequest\\s*\\)\\s*returns\\s*\\(\\s*stream\\s+DeliveryEvent\\s*\\)\\s*;"],
        failureHint: "Добавь `rpc WatchDelivery(WatchDeliveryRequest) returns (stream DeliveryEvent);`",
      },
      {
        id: "bidi-stream",
        name: "Bidirectional Streaming RPC: DispatchChat",
        description: "Двунаправленный поток ChatMessage",
        mustMatch: ["rpc\\s+DispatchChat\\s*\\(\\s*stream\\s+ChatMessage\\s*\\)\\s*returns\\s*\\(\\s*stream\\s+ChatMessage\\s*\\)\\s*;"],
        failureHint: "Добавь `rpc DispatchChat(stream ChatMessage) returns (stream ChatMessage);`",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Ключевое слово stream",
        content:
          "В gRPC тип стриминга задаётся одним словом `stream`: перед типом аргумента — Client Streaming, перед возвращаемым типом — Server Streaming, с обеих сторон — Bidirectional.",
      },
      {
        level: 2,
        title: "Зачем нужен FieldMask",
        content:
          "Когда клиент шлёт `UpdateCourier(courier={id:\"1\", active:false}, update_mask={paths:[\"active\"]})`, сервер обновляет в Postgres ТОЛЬКО колонку `active`, не затирая `name` и `vehicle` пустыми строками!",
      },
      {
        level: 3,
        title: "Полный блок CourierService",
        content: "Сверь сигнатуры всех четырёх методов.",
        codeSnippet: `service CourierService {
  rpc UpdateCourier(UpdateCourierRequest) returns (Courier);
  rpc UploadLocations(stream LocationPoint) returns (UploadSummary);
  rpc WatchDelivery(WatchDeliveryRequest) returns (stream DeliveryEvent);
  rpc DispatchChat(stream ChatMessage) returns (stream ChatMessage);
}`,
      },
    ],
    solutionCode: `syntax = "proto3";

package delivery.v1;

option go_package = "github.com/acme/delivery/gen/delivery/v1;deliveryv1";

import "google/protobuf/field_mask.proto";

message Courier {
  string id = 1;
  string name = 2;
  string vehicle = 3;
  bool active = 4;
}

message UpdateCourierRequest {
  Courier courier = 1;
  google.protobuf.FieldMask update_mask = 2;
}

message LocationPoint {
  string courier_id = 1;
  double lat = 2;
  double lng = 3;
}

message UploadSummary {
  int32 points_received = 1;
}

message WatchDeliveryRequest {
  string order_id = 1;
}

message DeliveryEvent {
  string order_id = 1;
  string status = 2;
}

message ChatMessage {
  string sender_id = 1;
  string text = 2;
}

service CourierService {
  rpc UpdateCourier(UpdateCourierRequest) returns (Courier);
  rpc UploadLocations(stream LocationPoint) returns (UploadSummary);
  rpc WatchDelivery(WatchDeliveryRequest) returns (stream DeliveryEvent);
  rpc DispatchChat(stream ChatMessage) returns (stream ChatMessage);
}
`,
    solutionExplanation:
      "Один чистый `.proto`-файл покрывает все 4 модели взаимодействия gRPC и безопасный PATCH через `FieldMask`.",
  },
  {
    id: "m4-buf-gen-config",
    moduleSlug: "protobuf-contracts",
    order: 4,
    title: "Конфигурация генерации кода: buf.gen.yaml",
    subtitle: "Настрой плагины protoc-gen-go и protoc-gen-go-grpc с paths=source_relative",
    difficulty: "middle",
    xp: 140,
    estimatedMinutes: 10,
    levelBadge: "buf CLI",
    tags: ["buf", "protoc", "codegen", "yaml"],
    kind: "yaml-check",
    scenario:
      "Чтобы генерировать `*.pb.go` и `*_grpc.pb.go` одной командой `buf generate`, напиши современный `buf.gen.yaml` (version: v2) с `managed` режимом и двумя плагинами: `protoc-gen-go` и `protoc-gen-go-grpc`, складывающими сгенерированный код в `gen/go` с опцией `paths=source_relative`.",
    requirements: [
      "Укажи `version: v2`.",
      "Включи секцию `plugins:`.",
      "Подключи плагин для Go-структур (`protoc-gen-go` или `buf.build/protocolbuffers/go`) с `out: gen/go` и `opt: paths=source_relative`.",
      "Подключи плагин для gRPC-серверов и клиентов (`protoc-gen-go-grpc` или `buf.build/grpc/go`) с `out: gen/go` и `opt: paths=source_relative`.",
    ],
    entryFile: "buf.gen.yaml",
    language: "yaml",
    starterCode: `# Конфигурация генерации Go + gRPC из .proto файлов
version: v2

plugins:
  # TODO: подключи protoc-gen-go (out: gen/go, opt: paths=source_relative)
  # TODO: подключи protoc-gen-go-grpc (out: gen/go, opt: paths=source_relative)
`,
    staticChecks: [
      {
        id: "version-v2",
        name: "version: v2",
        description: "Используется современный формат buf.gen.yaml v2",
        mustMatch: ["version:\\s*v2"],
        failureHint: "Укажи `version: v2` в начале файла",
      },
      {
        id: "plugin-go",
        name: "Плагин генерации Protobuf Go (protoc-gen-go / buf.build/protocolbuffers/go)",
        description: "Подключён генератор *.pb.go",
        anyMatch: ["protoc-gen-go\\b", "buf\\.build/protocolbuffers/go"],
        failureHint: "Добавь плагин `local: protoc-gen-go` или `remote: buf.build/protocolbuffers/go`",
      },
      {
        id: "plugin-grpc",
        name: "Плагин генерации gRPC Go (protoc-gen-go-grpc / buf.build/grpc/go)",
        description: "Подключён генератор *_grpc.pb.go",
        anyMatch: ["protoc-gen-go-grpc\\b", "buf\\.build/grpc/go"],
        failureHint: "Добавь плагин `local: protoc-gen-go-grpc` или `remote: buf.build/grpc/go`",
      },
      {
        id: "out-and-opt",
        name: "out: gen/go и paths=source_relative",
        description: "Выходная директория и source_relative пути настроены",
        mustMatch: ["out:\\s*gen/go", "paths=source_relative"],
        failureHint: "Укажи `out: gen/go` и `opt: paths=source_relative` (или список opt)",
      },
    ],
    hints: [
      {
        level: 1,
        title: "Локальные или удалённые плагины",
        content:
          "В `buf.gen.yaml` v2 каждый плагин описывается через `local: protoc-gen-go` (если установлен в `$PATH`) либо `remote: buf.build/protocolbuffers/go` (выполняется в облаке Buf без локального `protoc`).",
      },
      {
        level: 2,
        title: "Опция paths=source_relative",
        content:
          "Опция `paths=source_relative` гарантирует, что файл `proto/payments/v1/payment.proto` сгенерируется ровно в `gen/go/payments/v1/payment.pb.go`, не создавая вложенную папку `github.com/acme/...`!",
      },
      {
        level: 3,
        title: "Готовая структура",
        content: "Добавь два элемента в массив `plugins:` с `out: gen/go` и `opt: paths=source_relative`.",
      },
    ],
    solutionCode: `version: v2

plugins:
  - local: protoc-gen-go
    out: gen/go
    opt:
      - paths=source_relative
  - local: protoc-gen-go-grpc
    out: gen/go
    opt:
      - paths=source_relative
`,
    solutionExplanation:
      "Два плагина (`protoc-gen-go` + `protoc-gen-go-grpc`) с `paths=source_relative` дают предсказуемую структуру сгенерированного кода, готовую для импорта в Go-сервис.",
  },
];
