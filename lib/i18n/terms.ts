import type { Lang } from "./config"
import type { LegalDoc } from "./legal"

/**
 * The Terms of Service in each language. The English text is the original;
 * the others are translations, and say so (`terms.translationNote`).
 * Plain words on purpose: people should be able to read it in two minutes.
 */
export const TERMS: Record<Lang, LegalDoc> = {
	en: {
		title: "Amhra Terms of Service",
		intro: "These are the rules for using Amhra, the Discord music bot and its dashboard. We kept them short and plain.",
		sections: [
			["1. Agreeing to these terms", [
				"By using the Amhra Discord bot or its dashboard (\"Amhra\"), you agree to these terms and to our [Privacy Policy](/privacy). In Discord, the first time you use Amhra it shows these terms and the Privacy Policy with an \"Agree\" button. Pressing \"Agree\" or \"Use voice commands\" is how you agree, and makes you an Amhra user. Until then, only `/privacy` works. If you don't agree, please don't use Amhra.",
			]],
			["2. Who can use Amhra", [
				"You must be at least 13 years old, or older if the law where you live requires it. If you are under 18, or under the age of adulthood where you live, you need a parent or guardian's permission before using Amhra, and they agree to these terms for you. You must also follow Discord's Terms of Service and Community Guidelines.",
			]],
			["3. What you can play", [
				"Only play content you have the right to play, and follow copyright law and YouTube's terms. Don't use Amhra to play anything illegal or hateful, or anything that breaks other people's rights.",
			]],
			["4. Using Amhra fairly", [
				{ list: [
					"Don't try to break, overload or get around the limits of Amhra, its server or its accounts.",
					"Don't use Amhra to spam, harass or harm anyone.",
					"Don't use someone else's account or passkey without their permission.",
				] },
			]],
			["5. Your data", [
				"Amhra keeps some data about you, such as the songs you listened to and short clips of you saying its name. The [Privacy Policy](/privacy) explains what we keep, why, for how long, and how to turn each part off or delete it with `/privacy`.",
			]],
			["6. Your responsibility", [
				"You are responsible for how you use Amhra and what you play with it. If your use breaks the law or these terms and that leads to a claim against us, you agree to cover the cost, as far as the law allows.",
			]],
			["7. Suspending access", [
				"We may limit, suspend or end your access if you break these terms or harm other users, us or anyone else. Where the law requires it, we may report illegal activity to the authorities.",
			]],
			["8. No guarantees", [
				"Amhra is provided \"as is\". We do our best, but we can't promise it will always work, be free of errors, or stay available.",
			]],
			["9. Limits of our liability", [
				"As far as the law allows, we are not liable for indirect or consequential losses from using Amhra. Nothing in these terms limits liability that the law does not let us limit, such as for intentional acts or gross negligence.",
			]],
			["10. Changes to these terms", [
				"We may change these terms. When we do, we update the date at the top, and for important changes we tell people in advance on the dashboard or in Discord. If you keep using Amhra after a change takes effect, you accept the new terms.",
			]],
			["11. Which law applies, and no arbitration", [
				"These terms comply with, and follow, the law of the place where Amhra's server is located{countryNote}, and disputes go to the courts there. By agreeing to these terms, you waive any right to have a dispute with us settled by arbitration, as far as that law allows. We have the final say on how these terms are read and applied, as far as that law allows; this does not take away your right to go to court. You keep any rights that the consumer laws where you live give you.",
			]],
			["12. Contact", [
				"Questions about these terms: {contact}.",
			]],
		],
		closing: "By using Amhra, you agree to these terms.",
		countryNote: " ({name})",
		fallback: {
			operator: "the owner of this Amhra bot",
			contact: "sign in, open a ticket on the [Help page](/help) and pick \"Privacy or data request\"",
		},
	},
	ja: {
		title: "Amhra 利用規約",
		intro: "Discord 音楽ボット Amhra とそのダッシュボードを使うためのルールです。短く、わかりやすく書きました。",
		sections: [
			["1. 規約への同意", [
				"Amhra の Discord ボットまたはダッシュボード（以下「Amhra」）を利用すると、本規約と[プライバシーポリシー](/privacy)に同意したことになります。Discord で初めて Amhra を使うと、本規約とプライバシーポリシーが「同意する」ボタンとともに表示されます。「同意する」または「音声コマンドを使う」を押すことで同意したことになり、Amhra の利用者になります。それまでは `/privacy` だけが使えます。同意しない場合は Amhra を利用しないでください。",
			]],
			["2. 利用できる人", [
				"13 歳以上であること（お住まいの地域の法律がそれ以上の年齢を定める場合はその年齢以上）が必要です。18 歳未満（またはお住まいの地域の成年年齢未満）の方は、Amhra を利用する前に保護者の同意を得る必要があり、保護者があなたに代わって本規約に同意するものとします。また、Discord の利用規約とコミュニティガイドラインを守る必要があります。",
			]],
			["3. 再生できるもの", [
				"再生する権利のあるコンテンツだけを再生し、著作権法と YouTube の規約を守ってください。違法なもの、差別的なもの、他人の権利を侵害するものの再生に Amhra を使わないでください。",
			]],
			["4. 公正な利用", [
				{ list: [
					"Amhra、そのサーバー、アカウントを壊したり、過負荷をかけたり、制限を回避したりしないでください。",
					"スパム、嫌がらせ、他人を傷つける目的で Amhra を使わないでください。",
					"他人のアカウントやパスキーを本人の許可なく使わないでください。",
				] },
			]],
			["5. あなたのデータ", [
				"Amhra は、聴いた曲や、あなたがボットの名前を呼んだ短い音声など、あなたに関する一部のデータを保存します。何を、なぜ、どのくらいの期間保存するか、また `/privacy` でそれぞれをオフにしたり削除したりする方法は[プライバシーポリシー](/privacy)に書いてあります。",
			]],
			["6. 利用者の責任", [
				"Amhra の使い方と、Amhra で再生するものについては、あなたが責任を負います。あなたの利用が法律や本規約に違反し、それによって当方に請求が生じた場合、法律で認められる範囲で、その費用を負担することに同意したものとします。",
			]],
			["7. 利用の停止", [
				"本規約に違反した場合や、他の利用者、当方、その他の人に害を与えた場合、当方は利用を制限、停止、または終了することがあります。法律で求められる場合、違法行為を当局に報告することがあります。",
			]],
			["8. 保証しないこと", [
				"Amhra は「現状のまま」提供されます。できる限りのことはしますが、常に動作すること、エラーがないこと、提供が続くことは約束できません。",
			]],
			["9. 責任の制限", [
				"法律で認められる範囲で、当方は Amhra の利用による間接的または派生的な損害について責任を負いません。故意や重大な過失による責任など、法律上制限できない責任を本規約が制限することはありません。",
			]],
			["10. 規約の変更", [
				"当方は本規約を変更することがあります。変更したときは上部の日付を更新し、重要な変更はダッシュボードまたは Discord で事前にお知らせします。変更の効力発生後も Amhra を使い続けた場合、新しい規約に同意したものとみなします。",
			]],
			["11. 準拠法と仲裁の放棄", [
				"本規約は、Amhra のサーバーが所在する地{countryNote}の法律に従い、これに準拠します。紛争はその地の裁判所で解決します。本規約に同意することで、あなたは、その法律で認められる範囲で、当方との紛争を仲裁によって解決する権利を放棄します。本規約の解釈と適用については、その法律で認められる範囲で当方が最終的に判断します。これにより、あなたが裁判所に訴える権利が失われることはありません。お住まいの地域の消費者保護法があなたに与える権利は失われません。",
			]],
			["12. お問い合わせ", [
				"本規約に関するお問い合わせ：{contact}。",
			]],
		],
		closing: "Amhra を利用することで、本規約に同意したものとします。",
		countryNote: "（{name}）",
		fallback: {
			operator: "この Amhra ボットの運営者",
			contact: "ログインして[ヘルプページ](/help)でチケットを作成し、「プライバシー・データに関する請求」を選んでください",
		},
	},
	ko: {
		title: "Amhra 이용약관",
		intro: "Discord 음악 봇 Amhra와 대시보드를 이용하기 위한 규칙입니다. 짧고 쉽게 썼습니다.",
		sections: [
			["1. 약관 동의", [
				"Amhra Discord 봇 또는 대시보드(이하 \"Amhra\")를 이용하면 본 약관과 [개인정보 처리방침](/privacy)에 동의하는 것입니다. Discord에서 Amhra를 처음 사용하면 본 약관과 개인정보 처리방침이 \"동의\" 버튼과 함께 표시됩니다. \"동의\" 또는 \"음성 명령 사용\"을 눌러야 동의한 것이 되며, Amhra 이용자가 됩니다. 그 전에는 `/privacy`만 사용할 수 있습니다. 동의하지 않는다면 Amhra를 이용하지 마세요.",
			]],
			["2. 이용 자격", [
				"만 13세 이상이어야 하며, 거주 지역의 법이 더 높은 나이를 정하면 그 나이 이상이어야 합니다. 만 18세 미만(또는 거주 지역의 성년 연령 미만)이라면 Amhra를 이용하기 전에 부모나 보호자의 허락을 받아야 하며, 보호자가 이용자를 대신해 본 약관에 동의합니다. 또한 Discord 서비스 약관과 커뮤니티 가이드라인을 지켜야 합니다.",
			]],
			["3. 재생할 수 있는 것", [
				"재생할 권리가 있는 콘텐츠만 재생하고, 저작권법과 YouTube 약관을 지켜 주세요. 불법적이거나 혐오스러운 콘텐츠, 타인의 권리를 침해하는 콘텐츠를 재생하는 데 Amhra를 사용하지 마세요.",
			]],
			["4. 공정한 이용", [
				{ list: [
					"Amhra, 서버 또는 계정을 망가뜨리거나, 과부하를 주거나, 제한을 우회하려 하지 마세요.",
					"스팸, 괴롭힘 또는 다른 사람에게 해를 끼치는 데 Amhra를 사용하지 마세요.",
					"다른 사람의 계정이나 패스키를 허락 없이 사용하지 마세요.",
				] },
			]],
			["5. 내 데이터", [
				"Amhra는 들은 곡, 봇의 이름을 부른 짧은 음성 등 일부 데이터를 보관합니다. 무엇을, 왜, 얼마나 오래 보관하는지, 그리고 `/privacy`로 각 항목을 끄거나 삭제하는 방법은 [개인정보 처리방침](/privacy)에 나와 있습니다.",
			]],
			["6. 이용자 책임", [
				"Amhra를 어떻게 사용하고 무엇을 재생하는지는 이용자의 책임입니다. 이용자의 행위가 법이나 본 약관을 위반하여 당사에 청구가 발생하면, 법이 허용하는 범위에서 그 비용을 부담하는 데 동의합니다.",
			]],
			["7. 이용 정지", [
				"본 약관을 위반하거나 다른 이용자, 당사 또는 다른 사람에게 해를 끼치면 이용을 제한, 정지 또는 종료할 수 있습니다. 법이 요구하는 경우 불법 행위를 관계 당국에 신고할 수 있습니다.",
			]],
			["8. 보증하지 않는 것", [
				"Amhra는 \"있는 그대로\" 제공됩니다. 최선을 다하지만 항상 작동하거나, 오류가 없거나, 계속 제공된다고 약속할 수는 없습니다.",
			]],
			["9. 책임의 제한", [
				"법이 허용하는 범위에서 당사는 Amhra 이용으로 인한 간접적 또는 결과적 손해에 대해 책임지지 않습니다. 고의나 중대한 과실에 대한 책임 등 법상 제한할 수 없는 책임은 본 약관으로 제한되지 않습니다.",
			]],
			["10. 약관 변경", [
				"당사는 본 약관을 변경할 수 있습니다. 변경 시 상단의 날짜를 갱신하고, 중요한 변경은 대시보드나 Discord에서 미리 알립니다. 변경이 효력을 발생한 뒤에도 Amhra를 계속 이용하면 새 약관에 동의하는 것입니다.",
			]],
			["11. 준거법 및 중재 포기", [
				"본 약관은 Amhra 서버가 있는 곳{countryNote}의 법률을 준수하고 따르며, 분쟁은 그곳의 법원에서 해결합니다. 본 약관에 동의함으로써 이용자는 그 법률이 허용하는 범위에서 당사와의 분쟁을 중재로 해결할 권리를 포기합니다. 본 약관의 해석과 적용은 그 법률이 허용하는 범위에서 당사가 최종적으로 결정합니다. 이것이 이용자가 법원에 소송을 제기할 권리를 빼앗지는 않습니다. 거주 지역의 소비자 보호법이 부여하는 권리는 그대로 유지됩니다.",
			]],
			["12. 문의", [
				"본 약관에 관한 문의: {contact}.",
			]],
		],
		closing: "Amhra를 이용함으로써 본 약관에 동의합니다.",
		countryNote: "({name})",
		fallback: {
			operator: "이 Amhra 봇의 운영자",
			contact: "로그인한 뒤 [도움말 페이지](/help)에서 티켓을 열고 \"개인정보 또는 데이터 요청\"을 선택해 주세요",
		},
	},
	zhTw: {
		title: "Amhra 服務條款",
		intro: "這是使用 Discord 音樂機器人 Amhra 及其控制台的規則。我們盡量寫得簡短易懂。",
		sections: [
			["1. 同意條款", [
				"使用 Amhra 的 Discord 機器人或控制台（下稱「Amhra」），即表示你同意本條款及我們的[隱私權政策](/privacy)。在 Discord 首次使用 Amhra 時，會顯示本條款及隱私權政策，並附有「同意」按鈕。按下「同意」或「使用語音指令」即表示你同意，並成為 Amhra 用戶。在此之前，只能使用 `/privacy`。如你不同意，請不要使用 Amhra。",
			]],
			["2. 誰可以使用 Amhra", [
				"你必須年滿 13 歲；如你所在地的法律要求更高年齡，則須達到該年齡。如你未滿 18 歲（或未達你所在地的成年年齡），使用 Amhra 前須取得父母或監護人的同意，並由其代你同意本條款。你亦須遵守 Discord 的服務條款及社群守則。",
			]],
			["3. 可以播放的內容", [
				"只播放你有權播放的內容，並遵守版權法及 YouTube 的條款。不要用 Amhra 播放任何違法、仇恨或侵犯他人權利的內容。",
			]],
			["4. 公平使用", [
				{ list: [
					"不要嘗試破壞 Amhra、其伺服器或帳戶，令其超出負荷，或繞過其限制。",
					"不要用 Amhra 發送垃圾訊息、騷擾或傷害任何人。",
					"未經許可，不要使用他人的帳戶或通行密鑰。",
				] },
			]],
			["5. 你的資料", [
				"Amhra 會保存一些關於你的資料，例如你聽過的歌曲，以及你叫出它名字的短片段錄音。[隱私權政策](/privacy)說明我們保存什麼、為何保存、保存多久，以及如何用 `/privacy` 關閉或刪除每一項。",
			]],
			["6. 你的責任", [
				"你須為自己如何使用 Amhra 及用它播放的內容負責。如你的使用違反法律或本條款，並因此令我們遭受索賠，你同意在法律容許的範圍內承擔相關費用。",
			]],
			["7. 暫停使用", [
				"如你違反本條款，或傷害其他用戶、我們或任何人，我們可限制、暫停或終止你的使用權。在法律要求時，我們可向有關當局舉報違法活動。",
			]],
			["8. 不作保證", [
				"Amhra 按「現狀」提供。我們會盡力而為，但不能保證它一直運作、沒有錯誤或持續提供。",
			]],
			["9. 責任限制", [
				"在法律容許的範圍內，我們不就使用 Amhra 引致的間接或相應損失負責。本條款不會限制法律不容許限制的責任，例如因故意或嚴重疏忽而產生的責任。",
			]],
			["10. 條款修改", [
				"我們可能會修改本條款。修改時，我們會更新頂部的日期；如屬重要修改，會事先在控制台或 Discord 通知。修改生效後你繼續使用 Amhra，即表示你接受新條款。",
			]],
			["11. 適用法律及放棄仲裁", [
				"本條款遵守並受 Amhra 伺服器所在地{countryNote}的法律管轄，爭議由當地法院處理。同意本條款，即表示你在該法律容許的範圍內，放棄以仲裁解決與我們之間爭議的權利。在該法律容許的範圍內，本條款的解釋及適用由我們作最終決定；這不影響你向法院提出訴訟的權利。你所在地消費者法律給予你的權利不受影響。",
			]],
			["12. 聯絡我們", [
				"有關本條款的查詢：{contact}。",
			]],
		],
		closing: "使用 Amhra 即表示你同意本條款。",
		countryNote: "（{name}）",
		fallback: {
			operator: "此 Amhra 機器人的營運者",
			contact: "請登入後在[幫助頁面](/help)開立求助單，並選擇「隱私或資料請求」",
		},
	},
}
