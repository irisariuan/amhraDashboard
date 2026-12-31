import type { Lang } from "./config"
import type { LegalDoc } from "./legal"

/**
 * The Privacy Policy in each language; English is the original. It follows
 * the law of wherever the bot's server is (AMHRA_LEGAL_COUNTRY names it, see
 * ./legal.ts), with the extra rights other regions give in section 10.
 * Nothing here names one country, because others deploy Amhra too.
 *
 * Keep it true to the bot: the list in section 2 follows amhra's
 * lib/privacyPlan.ts (choices, defaults, keep times) and lib/log/prune.ts
 * (30-day logs). Change both together, and LEGAL_UPDATED in ./legal.ts.
 */
export const PRIVACY_POLICY: Record<Lang, LegalDoc> = {
	en: {
		title: "Amhra Privacy Policy",
		intro: "This policy explains what Amhra, the Discord music bot and its dashboard, keeps about you, why, for how long, and how you can see, download or delete it.",
		sections: [
			["1. Who we are", [
				"Amhra is run by {operator} (\"we\"). The bot's server and all the data below are in one country{countryNote}, and we comply with that country's personal data protection law. Our name and address are available on request.",
				"For questions, requests or complaints about your data: {contact}.",
			]],
			["2. What we keep, and for how long", [
				"Most of this is on until you turn it off with `/privacy` in Discord or on the dashboard's Privacy tab. Turning something off also deletes what it kept, unless it says otherwise below.",
				{ table: { head: ["What we keep", "Default", "How long"], rows: [
					["**Songs you listened to**: songs played while you were in the voice channel, kept under your Discord ID and used for radio mode.", "On", "Until you turn it off"],
					["**Commands you used**: which command, when and in which server. Never what you typed or said. Shown to you as your own stats.", "On", "90 days, up to 1,000"],
					["**Voice commands**: when you say the bot's name in a voice channel, it listens to what you say next and acts on it. Only for Amhra users (people who pressed \"Agree\" or \"Use voice commands\").", "On", "The audio is not kept"],
					["**Wake clips**: about one second of audio from when the bot heard (or nearly heard) its name, used to help it hear its name better. Only for Amhra users.", "On", "90 days"],
					["**Your words in the bot's log**: what you said after the bot's name, used to tune how it understands commands. Turning it off stops new lines but does not remove old ones.", "Off", "30 days"],
					["**Recent requests**: what you asked by voice or in chat, so a follow-up like \"a bit louder\" makes sense. For about a minute after the bot answers you in chat, it also reads your next messages in that channel, even without a tag, to see if they are for it.", "On", "1 minute, in memory only"],
					["**Chat context**: your last few messages in a channel, read when someone tags the bot there so it can follow the conversation.", "On", "Never stored"],
					["**Server song history**: songs played in each server, with no names attached, used for radio mode.", "Always", "Kept"],
					["**Your settings**: your language and the other choices you made.", "–", "Until you delete them"],
					["**Song links**: which song you linked a video to, or said is wrong, kept under your Discord ID. Others only see how many people chose a song, not who.", "–", "Until you undo it or delete your data"],
					["**Dashboard account**: your display name if you gave one, your passkey's public key (we never have a password), and, if you linked Discord, your Discord ID, username and the sign-in tokens Discord gave us.", "–", "While you have the account"],
					["**Sign-in sessions**: a sign-in cookie and the name of the browser that created it.", "–", "30 days from last use; guest links 6 hours"],
					["**Help tickets**: what you write in a help or bug report ticket, and our replies. Only you and the admins who handle tickets can see them.", "–", "1 year after the ticket is closed"],
					["**Bot log files**: commands, errors and events, used to find and fix problems.", "Always", "30 days, then deleted automatically"],
				] } },
				"We do not keep recordings of your voice commands. Speech is turned into text on our own server, used for the command, and then dropped. Only wake clips, described above, are saved.",
			]],
			["3. Why we use it", [
				{ list: [
					"To run the bot's commands, voice features and dashboard.",
					"To suggest songs in radio mode.",
					"To show you your own stats.",
					"To help the bot hear its name and understand requests better.",
					"To keep the service safe, and to find and fix problems.",
					"To answer your requests and meet legal duties.",
				] },
				"We do not use your data for advertising, and we do not sell it.",
			]],
			["4. Who else sees it", [
				"We do not give your personal information to anyone else, except when you agree, when the law requires it, or when it is needed to protect someone's life, body or property and we cannot ask you first.",
				"Amhra works with these services. Each has its own privacy policy:",
				{ list: [
					"**Discord**: the bot runs in Discord, so what you say and do there goes through Discord.",
					"**YouTube**: to find and play songs, and to find their lyrics and subtitles. We send the search words and the song, not who you are.",
					"**LRCLIB**: to find lyrics. We send the song name, not who you are.",
					"**MusicBrainz** and its **Cover Art Archive**: to find a song's real name, artist, album, genre, cover and new releases. We send song and artist names and what you type to find a song, not who you are.",
					"**Apple Music**: to find an album's moving cover. We send artist, album and song names, not who you are. The covers come to you through our server, so Apple does not see you.",
				] },
				"The language model that reads your requests runs on our own server. If we ever use an outside AI service, we will add it here before we start.",
			]],
			["5. Where it is stored", [
				"On our server{countryNote}. Discord and YouTube run from the United States and other countries; when you use the bot inside Discord, your messages pass through Discord under its own policy.",
			]],
			["6. How we protect it", [
				{ list: [
					"Only the owner can reach the server and the data on it. Dashboard admins the owner gives the Logs permission can also read the bot's logs, and help tickets are visible to the admins who handle them.",
					"Dashboard sign-in uses passkeys, not passwords.",
					"Our own sign-in tokens (dashboard sessions and guest links) are stored only as hashes. The sign-in tokens Discord gave us are kept as they are, so the dashboard can see which Discord servers you're in.",
					"Sign-in cookies can't be read by scripts on the page.",
					"The dashboard is served over HTTPS.",
					"Data is deleted on the schedule in section 2.",
				] },
			]],
			["7. Your choices and rights", [
				"At any time, free of charge, you can:",
				{ list: [
					"See what we keep: `/privacy show`, or the dashboard's Privacy tab.",
					"Download it: `/privacy export`, or \"Download\" on the Privacy tab.",
					"Turn any part on or off: `/privacy set`, or the switches on the Privacy tab.",
					"Delete it: `/privacy forget`, or the delete buttons on the Privacy tab.",
					"Delete your whole Amhra account, including your dashboard account: `/privacy delete-account`. Anything you turned off stays off, so we never start collecting it again.",
					"Ask for anything else: {contact}.",
				] },
				"Under the data protection law where our server is located, you can ask us to disclose, correct, add to or delete the personal information we hold about you, or to stop using it or giving it to others. We answer without undue delay, usually within 30 days. If you are not satisfied, you can also contact the data protection authority of that country.",
			]],
			["8. Cookies", [
				"The dashboard uses only the cookies it needs to work, and no tracking or advertising cookies:",
				{ list: [
					"`amhra_session`: keeps you signed in, 30 days.",
					"`amhra_anon`: a guest link's access, 6 hours.",
					"`amhra_oauth_state`: protects signing in with Discord, 10 minutes.",
					"`amhra-lang`: remembers your language.",
				] },
			]],
			["9. Children", [
				"You must be at least 13, or older if the law where you live requires it. If you are under 18, or under the age of adulthood where you live, you need a parent or guardian's permission before using Amhra, including for the features that are on by default. A parent or guardian can ask us to see, turn off or delete their child's data. If you believe a child under the minimum age has given us data, tell us and we will delete it.",
			]],
			["10. Extra rights where you live", [
				"Wherever you are, you have all the rights above. Some places give you more, and we honour them:",
				{ list: [
					"**European Economic Area and United Kingdom (GDPR, UK GDPR)**: we use your data to provide the bot you asked for, and for the features that are on by default (listen history, command stats, wake clips, chat context) on our legitimate interest in making the bot work well. You can object at any time by turning them off. You also have the right to restrict use and to data portability (`/privacy export` gives you a machine-readable file), and to complain to your local data protection authority. If our server is outside the EEA or the UK, we keep your data there only where that country is recognised as protecting personal data adequately, or with the safeguards the law requires.",
					"**California and other US states with privacy laws**: we do not sell or share your personal information, or use it for targeted advertising. You can ask to know, correct or delete it, and we will not treat you differently for asking.",
					"**South Korea (PIPA), Taiwan (PDPA), Hong Kong (PDPO) and elsewhere**: you can see, correct, stop and delete your data as described in section 7, and complain to your local privacy regulator.",
				] },
				"If the law where you live gives you a right that is not listed here, contact us and we will honour it.",
			]],
			["11. Changes to this policy", [
				"When this policy changes, we update the date at the top. For important changes, such as keeping a new kind of data, we tell people on the dashboard or in Discord before the change takes effect.",
			]],
		],
		closing: "Using Amhra is also covered by our [Terms of Service](/terms).",
		countryNote: " ({name})",
		fallback: {
			operator: "the owner of this Amhra bot",
			contact: "sign in, open a ticket on the [Help page](/help) and pick \"Privacy or data request\"",
		},
	},
	ja: {
		title: "Amhra プライバシーポリシー",
		intro: "このポリシーでは、Discord 音楽ボット Amhra とそのダッシュボードが、あなたについて何を、なぜ、どのくらいの期間保存するか、そしてそれを確認、ダウンロード、削除する方法を説明します。",
		sections: [
			["1. 運営者", [
				"Amhra は {operator}（以下「当方」）が運営しています。ボットのサーバーと以下のデータはすべて同じ国{countryNote}にあり、当方はその国の個人情報保護に関する法律に従って個人情報を取り扱います。当方の氏名と住所は、ご請求があればお知らせします。",
				"データに関するご質問、ご請求、苦情の窓口：{contact}。",
			]],
			["2. 保存するデータと期間", [
				"ほとんどの項目は、Discord の `/privacy` またはダッシュボードの「プライバシー」タブでオフにするまでオンです。オフにすると、下に別の記載がない限り、保存していたデータも削除されます。",
				{ table: { head: ["保存するデータ", "初期設定", "保存期間"], rows: [
					["**聴いた曲**：ボイスチャンネルにいる間に再生された曲。Discord ID に紐づけて保存し、ラジオモードに使います。", "オン", "オフにするまで"],
					["**使ったコマンド**：どのコマンドを、いつ、どのサーバーで使ったか。入力・発話の内容は含みません。あなた自身の統計として表示します。", "オン", "90 日、最大 1,000 件"],
					["**音声コマンド**：ボイスチャンネルでボットの名前を呼ぶと、続けて話した内容を聞き取って実行します。Amhra の利用者（「同意する」または「音声コマンドを使う」を押した人）だけが対象です。", "オン", "音声は保存しません"],
					["**呼びかけクリップ**：ボットが名前を聞き取った（または聞き取りかけた）ときの約 1 秒の音声。名前の聞き取りの学習に使います。Amhra の利用者のみ。", "オン", "90 日"],
					["**ボットのログ内のあなたの言葉**：ボットの名前の後に話した内容。コマンドの理解の調整に使います。オフにすると新しい記録は止まりますが、既存の行は消えません。", "オフ", "30 日"],
					["**直前のリクエスト**：音声またはチャットで頼んだこと。「もう少し大きく」のような続きの依頼を理解するためです。ボットがチャットで返答した後の約 1 分間は、そのチャンネルでのあなたの次のメッセージも、メンションがなくても、ボット宛てかどうかを判断するために読みます。", "オン", "1 分（メモリ内のみ）"],
					["**チャットの文脈**：誰かがボットをメンションしたとき、そのチャンネルでのあなたの直近数件のメッセージを読み、会話の流れを理解します。", "オン", "保存しません"],
					["**サーバーの再生履歴**：各サーバーで再生された曲。名前は紐づけず、ラジオモードに使います。", "常に", "保存"],
					["**あなたの設定**：言語やその他の選択。", "–", "削除するまで"],
					["**曲のリンク**：動画にリンクした曲や「違う」と報告した曲。Discord ID に紐づけて保存します。ほかの人には人数だけが表示され、誰が選んだかは表示されません。", "–", "取り消すか、データを削除するまで"],
					["**ダッシュボードのアカウント**：表示名（設定した場合）、パスキーの公開鍵（パスワードは持ちません）、Discord 連携時は Discord ID、ユーザー名、Discord から受け取ったログイン用トークン。", "–", "アカウントがある間"],
					["**ログインセッション**：ログイン用 Cookie と、それを作成したブラウザーの名前。", "–", "最後の利用から 30 日（ゲストリンクは 6 時間）"],
					["**ヘルプチケット**：ヘルプやバグ報告のチケットに書いた内容と当方の返信。見られるのはあなたとチケット担当の管理者だけです。", "–", "クローズから 1 年"],
					["**ボットのログファイル**：コマンド、エラー、イベントの記録。問題の発見と修正に使います。", "常に", "30 日後に自動削除"],
				] } },
				"音声コマンドの録音は保存しません。音声は当方のサーバー上で文字に変換され、コマンドに使われた後に破棄されます。保存されるのは上記の呼びかけクリップだけです。",
			]],
			["3. 利用目的", [
				{ list: [
					"ボットのコマンド、音声機能、ダッシュボードを動かすため。",
					"ラジオモードで曲を提案するため。",
					"あなた自身の統計を表示するため。",
					"ボットが名前を聞き取り、依頼を理解する精度を上げるため。",
					"サービスの安全を保ち、問題を見つけて修正するため。",
					"ご請求に対応し、法令上の義務を果たすため。",
				] },
				"データを広告に使うことはなく、販売もしません。",
			]],
			["4. 第三者への提供", [
				"ご本人の同意がある場合、法令に基づく場合、人の生命・身体・財産の保護のために必要でご本人の同意を得ることが難しい場合を除き、個人情報を第三者に提供しません。",
				"Amhra は次のサービスと連携しています。それぞれに独自のプライバシーポリシーがあります。",
				{ list: [
					"**Discord**：ボットは Discord 上で動くため、そこでの発言や操作は Discord を通ります。",
					"**YouTube**：曲の検索と再生、歌詞と字幕の検索のため。検索語と曲を送りますが、あなたが誰かは送りません。",
					"**LRCLIB**：歌詞の検索のため。曲名を送りますが、あなたが誰かは送りません。",
					"**MusicBrainz** とその **Cover Art Archive**：曲の正しい名前、アーティスト、アルバム、ジャンル、ジャケット、新曲を調べるため。曲名、アーティスト名、曲を探すときに入力した言葉を送りますが、あなたが誰かは送りません。",
					"**Apple Music**：アルバムの動くジャケットを探すため。アーティスト名、アルバム名、曲名を送りますが、あなたが誰かは送りません。ジャケットは当方のサーバーを通して届くので、Apple にあなたの情報は伝わりません。",
				] },
				"依頼を読み取る言語モデルは当方のサーバー上で動いています。外部の AI サービスを使う場合は、使い始める前にここに追記します。",
			]],
			["5. 保存場所", [
				"当方のサーバー{countryNote}です。Discord と YouTube は米国その他の国から運営されており、Discord 内でボットを使うとき、あなたのメッセージは Discord のポリシーのもとで Discord を通ります。",
			]],
			["6. 安全管理措置", [
				{ list: [
					"サーバーとそのデータにアクセスできるのは運営者だけです。ただし、運営者が「ログ」の権限を与えたダッシュボードの管理者はボットのログも閲覧でき、ヘルプチケットはその対応を担当する管理者も閲覧できます。",
					"ダッシュボードのログインにはパスワードではなくパスキーを使います。",
					"当方が発行するログイン用トークン（ダッシュボードのセッションとゲストリンク）はハッシュ値でのみ保存します。Discord から受け取ったログイン用トークンは、ダッシュボードがあなたの参加している Discord サーバーを確認できるよう、そのまま保存します。",
					"ログイン用 Cookie はページ上のスクリプトから読めません。",
					"ダッシュボードは HTTPS で提供します。",
					"データは第 2 項の期間に従って削除します。",
				] },
			]],
			["7. あなたの選択と権利", [
				"いつでも無料で、次のことができます。",
				{ list: [
					"保存内容の確認：`/privacy show`、またはダッシュボードの「プライバシー」タブ。",
					"ダウンロード：`/privacy export`、または「プライバシー」タブのダウンロード。",
					"項目ごとのオン・オフ：`/privacy set`、または「プライバシー」タブのスイッチ。",
					"削除：`/privacy forget`、または「プライバシー」タブの削除ボタン。",
					"ダッシュボードを含む Amhra のアカウント全体の削除：`/privacy delete-account`。オフにしたものはオフのまま残し、再び集めないようにします。",
					"その他のご請求：{contact}。",
				] },
				"サーバー所在地の個人情報保護に関する法律に基づき、当方が保有するあなたの個人データの開示、訂正・追加・削除、利用停止・消去、第三者提供の停止を請求できます。不当な遅滞なく、通常 30 日以内に回答します。ご満足いただけない場合は、その国の個人情報保護機関にご相談いただくこともできます。",
			]],
			["8. Cookie", [
				"ダッシュボードは動作に必要な Cookie だけを使い、追跡や広告の Cookie は使いません。",
				{ list: [
					"`amhra_session`：ログイン状態の維持、30 日。",
					"`amhra_anon`：ゲストリンクのアクセス、6 時間。",
					"`amhra_oauth_state`：Discord ログインの保護、10 分。",
					"`amhra-lang`：表示言語の記憶。",
				] },
			]],
			["9. お子さま", [
				"13 歳以上（お住まいの地域の法律がそれ以上を定める場合はその年齢以上）である必要があります。18 歳未満（またはお住まいの地域の成年年齢未満）の方は、初期設定でオンの機能を含め、Amhra を利用する前に保護者の同意が必要です。保護者は、お子さまのデータの確認、オフ、削除を求めることができます。最低年齢未満のお子さまがデータを提供したと思われる場合はご連絡ください。削除します。",
			]],
			["10. お住まいの地域による追加の権利", [
				"どこにお住まいでも、上記の権利はすべてあります。さらに多くの権利を定める地域もあり、当方はそれを尊重します。",
				{ list: [
					"**欧州経済領域と英国（GDPR、UK GDPR）**：あなたが求めたボットを提供するためにデータを使い、初期設定でオンの機能（再生履歴、コマンド統計、呼びかけクリップ、チャットの文脈）は、ボットをよく動かすという当方の正当な利益に基づいて使います。オフにすることでいつでも異議を唱えられます。処理の制限やデータポータビリティ（`/privacy export` で機械で読める形式のファイルを入手できます）の権利、お住まいの地域のデータ保護機関へ苦情を申し立てる権利もあります。当方のサーバーが EEA と英国の外にある場合、その国が十分な保護水準を認められているとき、または法律が求める保護措置をとったときに限り、そこでデータを保存します。",
					"**カリフォルニア州その他プライバシー法のある米国の州**：個人情報を販売・共有せず、ターゲティング広告にも使いません。開示、訂正、削除を求めることができ、求めたことで不利に扱うことはありません。",
					"**韓国（PIPA）、台湾（個人資料保護法）、香港（PDPO）その他の地域**：第 7 項のとおりデータの確認、訂正、利用停止、削除ができ、お住まいの地域の監督機関へ苦情を申し立てることができます。",
				] },
				"お住まいの地域の法律がここにない権利を定めている場合は、ご連絡ください。その権利を尊重します。",
			]],
			["11. ポリシーの変更", [
				"このポリシーを変更したときは、上部の日付を更新します。新しい種類のデータを保存するなどの重要な変更は、効力発生前にダッシュボードまたは Discord でお知らせします。",
			]],
		],
		closing: "Amhra のご利用には[利用規約](/terms)も適用されます。",
		countryNote: "（{name}）",
		fallback: {
			operator: "この Amhra ボットの運営者",
			contact: "ログインして[ヘルプページ](/help)でチケットを作成し、「プライバシー・データに関する請求」を選んでください",
		},
	},
	ko: {
		title: "Amhra 개인정보 처리방침",
		intro: "이 방침은 Discord 음악 봇 Amhra와 대시보드가 이용자에 대해 무엇을, 왜, 얼마나 오래 보관하는지, 그리고 이를 확인, 다운로드, 삭제하는 방법을 설명합니다.",
		sections: [
			["1. 운영자", [
				"Amhra는 {operator}(이하 \"당사\")가 운영합니다. 봇의 서버와 아래의 모든 데이터는 한 국가{countryNote}에 있으며, 당사는 그 국가의 개인정보 보호 법률에 따라 개인정보를 처리합니다. 당사의 이름과 주소는 요청 시 알려 드립니다.",
				"데이터에 관한 질문, 요청, 불만 접수: {contact}.",
			]],
			["2. 보관하는 데이터와 기간", [
				"대부분의 항목은 Discord의 `/privacy` 또는 대시보드의 개인정보 탭에서 끌 때까지 켜져 있습니다. 끄면 아래에 달리 적지 않은 한 보관하던 데이터도 삭제됩니다.",
				{ table: { head: ["보관하는 데이터", "기본값", "보관 기간"], rows: [
					["**들은 곡**: 음성 채널에 있는 동안 재생된 곡. Discord ID에 연결해 보관하며 라디오 모드에 사용합니다.", "켜짐", "끌 때까지"],
					["**사용한 명령어**: 어떤 명령어를 언제, 어느 서버에서 썼는지. 입력하거나 말한 내용은 포함하지 않습니다. 본인의 통계로 보여 줍니다.", "켜짐", "90일, 최대 1,000건"],
					["**음성 명령**: 음성 채널에서 봇의 이름을 부르면 이어서 말한 내용을 듣고 실행합니다. Amhra 이용자(\"동의\" 또는 \"음성 명령 사용\"을 누른 사람)만 해당됩니다.", "켜짐", "음성은 보관하지 않음"],
					["**호출 클립**: 봇이 이름을 들었을(또는 거의 들었을) 때의 약 1초 음성. 이름을 더 잘 알아듣도록 학습에 사용합니다. Amhra 이용자만 해당됩니다.", "켜짐", "90일"],
					["**봇 로그 속 내 말**: 봇 이름 뒤에 말한 내용. 명령어 이해를 조정하는 데 사용합니다. 끄면 새 기록은 멈추지만 기존 줄은 지워지지 않습니다.", "꺼짐", "30일"],
					["**최근 요청**: 음성이나 채팅으로 요청한 내용. \"조금 더 크게\" 같은 후속 요청을 이해하기 위해서입니다. 봇이 채팅에서 답한 뒤 약 1분 동안은 그 채널에 쓴 다음 메시지도, 태그가 없어도, 봇에게 하는 말인지 알기 위해 읽습니다.", "켜짐", "1분, 메모리에만"],
					["**채팅 맥락**: 누군가 봇을 태그하면 그 채널에서 내가 보낸 최근 몇 개의 메시지를 읽어 대화 흐름을 파악합니다.", "켜짐", "저장하지 않음"],
					["**서버 재생 기록**: 각 서버에서 재생된 곡. 이름은 연결하지 않으며 라디오 모드에 사용합니다.", "항상", "보관"],
					["**내 설정**: 언어와 기타 선택 사항.", "–", "삭제할 때까지"],
					["**곡 연결**: 영상에 연결한 곡이나 틀렸다고 신고한 곡. Discord ID에 연결해 보관합니다. 다른 사람에게는 몇 명이 골랐는지만 보이고 누구인지는 보이지 않습니다.", "–", "취소하거나 데이터를 삭제할 때까지"],
					["**대시보드 계정**: 표시 이름(입력한 경우), 패스키의 공개 키(비밀번호는 보관하지 않음), Discord 연결 시 Discord ID, 사용자 이름, Discord가 준 로그인 토큰.", "–", "계정이 있는 동안"],
					["**로그인 세션**: 로그인 쿠키와 이를 만든 브라우저 이름.", "–", "마지막 사용 후 30일, 게스트 링크는 6시간"],
					["**도움 요청 티켓**: 도움 요청이나 버그 신고 티켓에 쓴 내용과 당사의 답변. 본인과 티켓을 담당하는 관리자만 볼 수 있습니다.", "–", "티켓이 닫힌 후 1년"],
					["**봇 로그 파일**: 명령어, 오류, 이벤트 기록. 문제를 찾고 고치는 데 사용합니다.", "항상", "30일 후 자동 삭제"],
				] } },
				"음성 명령의 녹음은 보관하지 않습니다. 음성은 당사 서버에서 텍스트로 바뀌어 명령에 쓰인 뒤 버려집니다. 저장되는 것은 위의 호출 클립뿐입니다.",
			]],
			["3. 이용 목적", [
				{ list: [
					"봇의 명령어, 음성 기능, 대시보드를 운영하기 위해.",
					"라디오 모드에서 곡을 추천하기 위해.",
					"본인의 통계를 보여 주기 위해.",
					"봇이 이름을 알아듣고 요청을 이해하는 능력을 높이기 위해.",
					"서비스를 안전하게 유지하고 문제를 찾아 고치기 위해.",
					"요청에 답하고 법적 의무를 지키기 위해.",
				] },
				"데이터를 광고에 쓰지 않으며 판매하지도 않습니다.",
			]],
			["4. 제3자 제공", [
				"이용자의 동의가 있거나, 법이 요구하거나, 사람의 생명·신체·재산을 보호하는 데 필요하고 미리 동의를 받기 어려운 경우를 제외하고 개인정보를 다른 사람에게 제공하지 않습니다.",
				"Amhra는 다음 서비스와 함께 작동합니다. 각 서비스에는 자체 개인정보 처리방침이 있습니다.",
				{ list: [
					"**Discord**: 봇이 Discord에서 작동하므로 그곳에서의 대화와 행동은 Discord를 거칩니다.",
					"**YouTube**: 곡을 찾고 재생하며 가사와 자막을 찾기 위해. 검색어와 곡을 보내며 이용자가 누구인지는 보내지 않습니다.",
					"**LRCLIB**: 가사를 찾기 위해. 곡 이름을 보내며 이용자가 누구인지는 보내지 않습니다.",
					"**MusicBrainz**와 그 **Cover Art Archive**: 곡의 정확한 이름, 아티스트, 앨범, 장르, 커버, 신곡을 찾기 위해. 곡 이름, 아티스트 이름, 곡을 찾을 때 입력한 말을 보내며 이용자가 누구인지는 보내지 않습니다.",
					"**Apple Music**: 앨범의 움직이는 커버를 찾기 위해. 아티스트, 앨범, 곡 이름을 보내며 이용자가 누구인지는 보내지 않습니다. 커버는 당사 서버를 거쳐 전달되므로 Apple은 이용자를 알 수 없습니다.",
				] },
				"요청을 읽는 언어 모델은 당사 서버에서 작동합니다. 외부 AI 서비스를 쓰게 되면 시작하기 전에 여기에 추가합니다.",
			]],
			["5. 보관 장소", [
				"당사 서버{countryNote}입니다. Discord와 YouTube는 미국 및 기타 국가에서 운영되며, Discord에서 봇을 사용할 때 메시지는 Discord의 방침에 따라 Discord를 거칩니다.",
			]],
			["6. 안전 조치", [
				{ list: [
					"서버와 그 안의 데이터에는 운영자만 접근할 수 있습니다. 다만 운영자가 \"로그\" 권한을 준 대시보드 관리자는 봇의 로그도 볼 수 있고, 도움 요청 티켓은 이를 담당하는 관리자도 볼 수 있습니다.",
					"대시보드 로그인은 비밀번호가 아닌 패스키를 사용합니다.",
					"당사가 발급하는 로그인 토큰(대시보드 세션과 게스트 링크)은 해시로만 저장합니다. Discord에서 받은 로그인 토큰은 대시보드가 당신이 참여한 Discord 서버를 확인할 수 있도록 그대로 보관합니다.",
					"로그인 쿠키는 페이지의 스크립트가 읽을 수 없습니다.",
					"대시보드는 HTTPS로 제공됩니다.",
					"데이터는 2항의 기간에 따라 삭제합니다.",
				] },
			]],
			["7. 나의 선택과 권리", [
				"언제든 무료로 다음을 할 수 있습니다.",
				{ list: [
					"보관 내용 확인: `/privacy show` 또는 대시보드의 개인정보 탭.",
					"다운로드: `/privacy export` 또는 개인정보 탭의 다운로드.",
					"항목별 켜기·끄기: `/privacy set` 또는 개인정보 탭의 스위치.",
					"삭제: `/privacy forget` 또는 개인정보 탭의 삭제 버튼.",
					"대시보드 계정을 포함한 Amhra 계정 전체 삭제: `/privacy delete-account`. 끈 항목은 다시 수집하지 않도록 꺼진 채로 남깁니다.",
					"기타 요청: {contact}.",
				] },
				"서버가 있는 곳의 개인정보 보호 법률에 따라 당사가 보유한 개인정보의 공개, 정정·추가·삭제, 이용 정지, 제3자 제공 정지를 요청할 수 있습니다. 부당한 지체 없이, 보통 30일 이내에 답합니다. 만족스럽지 않다면 그 국가의 개인정보 보호 기관에 문의할 수도 있습니다.",
			]],
			["8. 쿠키", [
				"대시보드는 작동에 필요한 쿠키만 사용하며 추적이나 광고용 쿠키는 쓰지 않습니다.",
				{ list: [
					"`amhra_session`: 로그인 유지, 30일.",
					"`amhra_anon`: 게스트 링크 접근, 6시간.",
					"`amhra_oauth_state`: Discord 로그인 보호, 10분.",
					"`amhra-lang`: 언어 기억.",
				] },
			]],
			["9. 아동", [
				"만 13세 이상(거주 지역의 법이 더 높은 나이를 정하면 그 나이 이상)이어야 합니다. 만 18세 미만(또는 거주 지역의 성년 연령 미만)이라면 기본값이 켜진 기능을 포함해 Amhra를 이용하기 전에 부모나 보호자의 허락이 필요합니다. 보호자는 자녀의 데이터를 열람, 끄기, 삭제하도록 요청할 수 있습니다. 최소 연령보다 어린 아동이 데이터를 제공했다고 생각되면 알려 주세요. 삭제하겠습니다.",
			]],
			["10. 지역별 추가 권리", [
				"어디에 있든 위의 권리는 모두 보장됩니다. 일부 지역은 더 많은 권리를 주며, 당사는 이를 존중합니다.",
				{ list: [
					"**유럽경제지역 및 영국(GDPR, UK GDPR)**: 요청한 봇을 제공하기 위해 데이터를 사용하며, 기본값이 켜진 기능(재생 기록, 명령어 통계, 호출 클립, 채팅 맥락)은 봇을 잘 작동시키려는 당사의 정당한 이익에 근거해 사용합니다. 끄는 방법으로 언제든 반대할 수 있습니다. 처리 제한권과 데이터 이동권(`/privacy export`로 기계가 읽을 수 있는 파일을 받을 수 있습니다), 거주 지역 데이터 보호 기관에 불만을 제기할 권리도 있습니다. 당사 서버가 EEA와 영국 밖에 있다면, 그 국가가 적정한 보호 수준을 인정받았거나 법이 요구하는 보호 조치를 갖춘 경우에만 그곳에 데이터를 보관합니다.",
					"**캘리포니아 및 개인정보 보호법이 있는 미국의 기타 주**: 개인정보를 판매하거나 공유하지 않으며 맞춤형 광고에 쓰지 않습니다. 열람, 정정, 삭제를 요청할 수 있으며 요청했다는 이유로 불이익을 주지 않습니다.",
					"**대한민국(개인정보 보호법), 대만(개인자료보호법), 홍콩(PDPO) 및 기타 지역**: 7항에 따라 데이터를 열람, 정정, 처리 정지, 삭제할 수 있으며 거주 지역 감독 기관에 불만을 제기할 수 있습니다.",
				] },
				"거주 지역의 법이 여기에 없는 권리를 준다면 알려 주세요. 그 권리를 존중하겠습니다.",
			]],
			["11. 방침 변경", [
				"이 방침이 바뀌면 상단의 날짜를 갱신합니다. 새로운 종류의 데이터를 보관하는 등 중요한 변경은 효력 발생 전에 대시보드나 Discord에서 알립니다.",
			]],
		],
		closing: "Amhra 이용에는 [이용약관](/terms)도 적용됩니다.",
		countryNote: "({name})",
		fallback: {
			operator: "이 Amhra 봇의 운영자",
			contact: "로그인한 뒤 [도움말 페이지](/help)에서 티켓을 열고 \"개인정보 또는 데이터 요청\"을 선택해 주세요",
		},
	},
	zhTw: {
		title: "Amhra 隱私權政策",
		intro: "本政策說明 Discord 音樂機器人 Amhra 及其控制台會保存哪些關於你的資料、為何保存、保存多久，以及你如何查看、下載或刪除這些資料。",
		sections: [
			["1. 營運者", [
				"Amhra 由{operator}（下稱「我們」）營運。機器人的伺服器及以下所有資料都位於同一個國家{countryNote}，我們依照該國的個人資料保護法律處理個人資料。如有需要，可向我們索取營運者的姓名及地址。",
				"有關你資料的查詢、請求或投訴：{contact}。",
			]],
			["2. 我們保存什麼、保存多久", [
				"大部分項目預設開啟，直到你在 Discord 用 `/privacy` 或在控制台的「隱私」分頁關閉。關閉後，除非下方另有說明，已保存的資料也會一併刪除。",
				{ table: { head: ["我們保存的資料", "預設", "保存多久"], rows: [
					["**你聽過的歌曲**：你在語音頻道時播放的歌曲，以你的 Discord ID 保存，用於電台模式。", "開啟", "直到你關閉"],
					["**你用過的指令**：用了哪個指令、何時、在哪個伺服器。不包括你輸入或說出的內容。會作為你自己的統計顯示給你。", "開啟", "90 天，最多 1,000 筆"],
					["**語音指令**：你在語音頻道叫出機器人的名字時，它會聽取你接著說的話並執行。只適用於 Amhra 用戶（按下「同意」或「使用語音指令」的人）。", "開啟", "不保存錄音"],
					["**喚醒片段**：機器人聽到（或差點聽到）它名字時約一秒的錄音，用來讓它更準確地聽到名字。只適用於 Amhra 用戶。", "開啟", "90 天"],
					["**機器人日誌中你說的話**：你在機器人名字之後說的內容，用來調整它理解指令的方式。關閉後不再記錄新內容，但已寫入的不會刪除。", "關閉", "30 天"],
					["**最近的請求**：你用語音或在聊天中提出的請求，讓「大聲一點」這類後續請求能被理解。機器人在聊天中回答你後約一分鐘內，也會讀取你在該頻道接下來的訊息（即使沒有標記），以判斷是否是對它說的。", "開啟", "一分鐘，只在記憶體中"],
					["**聊天上下文**：有人標記機器人時，會讀取你在該頻道最近的幾則訊息，讓機器人能跟上對話。", "開啟", "從不保存"],
					["**伺服器播放紀錄**：各伺服器播放過的歌曲，不附任何人的名字，用於電台模式。", "一律", "保存"],
					["**你的設定**：你的語言及其他選擇。", "–", "直到你刪除"],
					["**歌曲連結**：你為影片連結的歌曲，或你回報不對的歌曲，以你的 Discord ID 保存。其他人只會看到有多少人選擇，不會看到是誰。", "–", "直到你取消或刪除資料"],
					["**控制台帳戶**：顯示名稱（如有填寫）、通行密鑰的公鑰（我們從不保存密碼），以及如已連結 Discord，你的 Discord ID、使用者名稱和 Discord 給我們的登入權杖。", "–", "帳戶存在期間"],
					["**登入工作階段**：登入 Cookie 及建立它的瀏覽器名稱。", "–", "最後使用起 30 天；訪客連結 6 小時"],
					["**求助單**：你在求助或錯誤回報單中寫的內容及我們的回覆。只有你和負責處理求助單的管理員能看到。", "–", "關閉後 1 年"],
					["**機器人日誌檔**：指令、錯誤及事件的紀錄，用來找出並修正問題。", "一律", "30 天後自動刪除"],
				] } },
				"我們不保存語音指令的錄音。語音會在我們自己的伺服器上轉為文字，用於執行指令後即捨棄。只有上述的喚醒片段會被保存。",
			]],
			["3. 使用目的", [
				{ list: [
					"運作機器人的指令、語音功能及控制台。",
					"在電台模式中推薦歌曲。",
					"向你顯示你自己的統計。",
					"讓機器人更準確地聽到名字及理解請求。",
					"維護服務安全，找出並修正問題。",
					"回應你的請求及履行法律義務。",
				] },
				"我們不會把你的資料用於廣告，也不會出售。",
			]],
			["4. 誰還會看到", [
				"除非得到你的同意、法律要求，或為保護他人的生命、身體或財產而必要且無法事先徵求你的同意，否則我們不會把你的個人資料提供給任何其他人。",
				"Amhra 會與以下服務配合運作，各服務有自己的隱私權政策：",
				{ list: [
					"**Discord**：機器人在 Discord 上運作，所以你在那裡的言行會經過 Discord。",
					"**YouTube**：用來搜尋及播放歌曲，以及尋找歌詞和字幕。我們只傳送搜尋字詞和歌曲，不傳送你的身分。",
					"**LRCLIB**：用來搜尋歌詞。我們只傳送歌曲名稱，不傳送你的身分。",
					"**MusicBrainz** 及其 **Cover Art Archive**：用來查詢歌曲的正確名稱、演出者、專輯、曲風、封面和新歌。我們只傳送歌曲和演出者名稱，以及你尋找歌曲時輸入的文字，不傳送你的身分。",
					"**Apple Music**：用來尋找專輯的動態封面。我們只傳送演出者、專輯和歌曲名稱，不傳送你的身分。封面經由我們的伺服器傳給你，因此 Apple 不會看到你。",
				] },
				"讀取你請求的語言模型在我們自己的伺服器上運作。如我們將來使用外部 AI 服務，會在開始前先列於此處。",
			]],
			["5. 儲存地點", [
				"在我們的伺服器{countryNote}。Discord 和 YouTube 由美國及其他國家營運；你在 Discord 內使用機器人時，你的訊息會依 Discord 的政策經過 Discord。",
			]],
			["6. 我們如何保護資料", [
				{ list: [
					"只有營運者能存取伺服器及其中的資料。不過，營運者授予「日誌」權限的控制台管理員亦可查看機器人的日誌，求助單亦可由負責處理的管理員查看。",
					"控制台使用通行密鑰登入，而非密碼。",
					"我們自己發出的登入權杖（控制台工作階段和訪客連結）只以雜湊值保存。Discord 給我們的登入權杖則照原樣保存，讓控制台能查看你所在的 Discord 伺服器。",
					"登入 Cookie 無法被頁面上的指令碼讀取。",
					"控制台透過 HTTPS 提供。",
					"資料按第 2 節的期限刪除。",
				] },
			]],
			["7. 你的選擇與權利", [
				"你可以隨時免費：",
				{ list: [
					"查看我們保存的內容：`/privacy show`，或控制台的「隱私」分頁。",
					"下載：`/privacy export`，或「隱私」分頁的下載按鈕。",
					"開啟或關閉任何一項：`/privacy set`，或「隱私」分頁的開關。",
					"刪除：`/privacy forget`，或「隱私」分頁的刪除按鈕。",
					"刪除整個 Amhra 帳戶（包括控制台帳戶）：`/privacy delete-account`。已關閉的項目會保持關閉，不會再開始收集。",
					"提出其他請求：{contact}。",
				] },
				"依伺服器所在地的個人資料保護法律，你可要求我們公開、更正、補充或刪除我們持有的你的個人資料，或停止使用或停止提供給他人。我們會在無不當延誤下回覆，通常在 30 天內。如你不滿意，亦可聯絡該國的個人資料保護機關。",
			]],
			["8. Cookie", [
				"控制台只使用運作所需的 Cookie，不使用追蹤或廣告 Cookie：",
				{ list: [
					"`amhra_session`：保持登入，30 天。",
					"`amhra_anon`：訪客連結的存取權，6 小時。",
					"`amhra_oauth_state`：保護 Discord 登入，10 分鐘。",
					"`amhra-lang`：記住你的語言。",
				] },
			]],
			["9. 兒童", [
				"你必須年滿 13 歲；如你所在地的法律要求更高年齡，則須達到該年齡。如你未滿 18 歲（或未達你所在地的成年年齡），使用 Amhra（包括預設開啟的功能）前須取得父母或監護人的同意。父母或監護人可要求查看、關閉或刪除其子女的資料。如你認為未達最低年齡的兒童向我們提供了資料，請告訴我們，我們會刪除。",
			]],
			["10. 你所在地區的額外權利", [
				"無論你身在何處，你都享有以上所有權利。有些地區給你更多權利，我們亦會尊重：",
				{ list: [
					"**歐洲經濟區及英國（GDPR、UK GDPR）**：我們為提供你要求的機器人服務而使用你的資料；預設開啟的功能（播放紀錄、指令統計、喚醒片段、聊天上下文）則基於我們讓機器人運作良好的正當利益。你可隨時以關閉這些功能的方式提出反對。你亦有權限制處理、要求資料可攜（`/privacy export` 會給你機器可讀的檔案），以及向當地資料保護機關投訴。如我們的伺服器位於歐洲經濟區及英國以外，只有在該國獲認可對個人資料有充分保護，或已採取法律要求的保障措施時，我們才會在當地保存你的資料。",
					"**加州及其他有隱私法的美國州份**：我們不會出售或分享你的個人資料，也不會用於目標式廣告。你可要求知悉、更正或刪除你的資料，我們不會因你提出要求而差別對待你。",
					"**南韓（PIPA）、台灣（個人資料保護法）、香港（PDPO）及其他地區**：你可按第 7 節查看、更正、停止使用及刪除你的資料，並向當地的隱私監管機關投訴。",
				] },
				"如你所在地的法律給予你此處未列出的權利，請聯絡我們，我們會尊重該權利。",
			]],
			["11. 政策變更", [
				"本政策變更時，我們會更新頂部的日期。如屬重要變更（例如開始保存新類型的資料），我們會在生效前於控制台或 Discord 通知。",
			]],
		],
		closing: "使用 Amhra 亦須遵守我們的[服務條款](/terms)。",
		countryNote: "（{name}）",
		fallback: {
			operator: "此 Amhra 機器人的營運者",
			contact: "請登入後在[幫助頁面](/help)開立求助單，並選擇「隱私或資料請求」",
		},
	},
}
