import type { Lang } from "./config"

/**
 * The Terms of Service in each language. The English text is the original;
 * the others are translations, and say so (`terms.translationNote`).
 */
export interface Terms {
	title: string
	sections: [heading: string, body: string][]
	closing: string
}

export const TERMS: Record<Lang, Terms> = {
	"en": {
		"title": "Terms of Service for Amhra Discord Music Bot",
		"sections": [
			[
				"1. Acceptance of Terms",
				"By using the Amhra Discord Music Bot (\"the Bot\"), you agree to be bound by these Terms of Service. If you do not agree to these terms, you may not use the Bot."
			],
			[
				"2. Compliance with Laws",
				"You agree to use the Bot in compliance with all applicable local laws and regulations. You are solely responsible for ensuring that your use of the Bot does not violate any laws or regulations. You agree to take all responsibility and consequences to your actions."
			],
			[
				"3. Content Restrictions",
				"All songs played through the Bot must comply with copyright laws and any other applicable laws. You must have the legal right to play any content you choose to play using the Bot. The Bot must not be used to play any content that is illegal, offensive, or violates the rights of others."
			],
			[
				"4. Recording and Monitoring",
				"For diagnostic purposes, messages and voice statuses may be recorded and monitored. By using the Bot, you consent to this recording and monitoring. You may refuse giving permissions in your Discord settings to stop being monitored, while your access to the service may be limited if you do so."
			],
			[
				"5. User Responsibility and Liability",
				"You are solely responsible for your use of the Bot and any content you play using the Bot. You agree to indemnify and hold harmless the creators and operators of the Bot from any claims, damages, or legal actions arising from your use of the Bot."
			],
			[
				"6. Right to Pursue Legal Actions",
				"We reserve the right to pursue legal actions against any user who violates these Terms of Service or any applicable laws. This includes, but is not limited to, reporting illegal activities to the appropriate authorities."
			],
			[
				"7. Modifications to Terms",
				"We reserve the right to modify these Terms of Service at any time. Any changes will be effective immediately upon posting the revised Terms of Service. Your continued use of the Bot constitutes your acceptance of the modified Terms of Service."
			],
			[
				"8. Termination",
				"We reserve the right to terminate or suspend your access to the Bot at our sole discretion, without notice, for conduct that we believe violates these Terms of Service or is harmful to other users of the Bot, us, or third parties, or for any other reason."
			],
			[
				"9. Disclaimer of Warranties",
				"The Bot is provided \"as is\" and \"as available\" without warranties of any kind, either express or implied. We do not warrant that the Bot will be uninterrupted, error-free, or free of viruses or other harmful components."
			],
			[
				"10. Limitation of Liability",
				"In no event shall the creators or operators of the Bot be liable for any indirect, incidental, special, consequential, or punitive damages arising out of or in connection with your use of the Bot."
			],
			[
				"11. Governing Law",
				"These Terms of Service shall be governed by and construed in accordance with the laws of Hong Kong, without regard to its conflict of law principles."
			]
		],
		"closing": "By using the Amhra Discord Music Bot, you acknowledge that you have read, understood, and agree to be bound by these Terms of Service."
	},
	"ja": {
		"title": "Amhra Discord 音楽ボット 利用規約",
		"sections": [
			[
				"1. 規約への同意",
				"Amhra Discord 音楽ボット（以下「本ボット」）を利用することにより、あなたは本利用規約に拘束されることに同意したものとみなされます。本規約に同意しない場合、本ボットを利用することはできません。"
			],
			[
				"2. 法令の遵守",
				"あなたは、適用されるすべての地域の法令および規則を遵守して本ボットを利用することに同意します。本ボットの利用がいかなる法令または規則にも違反しないようにすることは、あなた自身の責任です。あなたは、自らの行為に関するすべての責任と結果を負うことに同意します。"
			],
			[
				"3. コンテンツの制限",
				"本ボットで再生するすべての楽曲は、著作権法およびその他の適用される法令を遵守していなければなりません。あなたは、本ボットで再生するあらゆるコンテンツについて、再生する法的権利を有していなければなりません。違法なコンテンツ、不快なコンテンツ、または他者の権利を侵害するコンテンツの再生に本ボットを使用してはなりません。"
			],
			[
				"4. 記録と監視",
				"診断のため、メッセージおよびボイスの状態が記録・監視される場合があります。本ボットを利用することにより、あなたはこの記録と監視に同意したものとみなされます。Discord の設定で権限の付与を拒否することで監視を止めることができますが、その場合サービスの利用が制限されることがあります。"
			],
			[
				"5. 利用者の責任",
				"本ボットの利用、および本ボットで再生するあらゆるコンテンツについては、あなたが単独で責任を負います。あなたは、本ボットの利用に起因するいかなる請求、損害、または法的措置についても、本ボットの作成者および運営者を補償し、免責することに同意します。"
			],
			[
				"6. 法的措置を取る権利",
				"当方は、本利用規約または適用される法令に違反した利用者に対して法的措置を取る権利を留保します。これには、違法行為を関係当局へ報告することが含まれますが、これに限りません。"
			],
			[
				"7. 規約の変更",
				"当方は、いつでも本利用規約を変更する権利を留保します。変更は、改訂後の利用規約を掲載した時点で直ちに効力を生じます。変更後も本ボットの利用を続けた場合、変更後の利用規約に同意したものとみなされます。"
			],
			[
				"8. 利用の停止",
				"当方は、本利用規約に違反する、または他の利用者・当方・第三者に害を及ぼすと判断した行為、その他いかなる理由によっても、当方の単独の裁量により、予告なく本ボットへのアクセスを終了または停止する権利を留保します。"
			],
			[
				"9. 保証の否認",
				"本ボットは「現状のまま」かつ「提供可能な範囲で」提供され、明示または黙示を問わずいかなる保証もありません。当方は、本ボットが中断しないこと、エラーがないこと、またはウイルスその他の有害な要素を含まないことを保証しません。"
			],
			[
				"10. 責任の制限",
				"いかなる場合においても、本ボットの作成者および運営者は、本ボットの利用に起因または関連して生じる間接的、付随的、特別、結果的、または懲罰的な損害について責任を負いません。"
			],
			[
				"11. 準拠法",
				"本利用規約は、抵触法の原則にかかわらず、香港の法律に準拠し、同法に従って解釈されるものとします。"
			]
		],
		"closing": "Amhra Discord 音楽ボットを利用することにより、あなたは本利用規約を読み、理解し、これに拘束されることに同意したことを認めるものとします。"
	},
	"ko": {
		"title": "Amhra Discord 음악 봇 이용약관",
		"sections": [
			[
				"1. 약관 동의",
				"Amhra Discord 음악 봇(이하 \"봇\")을 이용함으로써 귀하는 본 이용약관에 구속되는 것에 동의합니다. 본 약관에 동의하지 않는 경우 봇을 이용할 수 없습니다."
			],
			[
				"2. 법령 준수",
				"귀하는 적용되는 모든 지역 법령 및 규정을 준수하여 봇을 이용하는 데 동의합니다. 봇 이용이 어떠한 법령이나 규정도 위반하지 않도록 하는 것은 전적으로 귀하의 책임입니다. 귀하는 자신의 행위에 대한 모든 책임과 결과를 지는 데 동의합니다."
			],
			[
				"3. 콘텐츠 제한",
				"봇을 통해 재생되는 모든 곡은 저작권법 및 기타 적용되는 법령을 준수해야 합니다. 귀하는 봇으로 재생하려는 모든 콘텐츠에 대해 재생할 법적 권리를 가지고 있어야 합니다. 불법적이거나 불쾌하거나 타인의 권리를 침해하는 콘텐츠를 재생하는 데 봇을 사용해서는 안 됩니다."
			],
			[
				"4. 기록 및 모니터링",
				"진단 목적으로 메시지와 음성 상태가 기록되고 모니터링될 수 있습니다. 봇을 이용함으로써 귀하는 이러한 기록과 모니터링에 동의합니다. Discord 설정에서 권한 부여를 거부하여 모니터링을 중단할 수 있으나, 이 경우 서비스 이용이 제한될 수 있습니다."
			],
			[
				"5. 이용자 책임",
				"봇의 이용과 봇으로 재생하는 모든 콘텐츠에 대한 책임은 전적으로 귀하에게 있습니다. 귀하는 봇 이용으로 인해 발생하는 모든 청구, 손해 또는 법적 조치로부터 봇의 제작자와 운영자를 면책하고 보호하는 데 동의합니다."
			],
			[
				"6. 법적 조치를 취할 권리",
				"당사는 본 이용약관 또는 적용되는 법령을 위반한 이용자에 대해 법적 조치를 취할 권리를 보유합니다. 여기에는 불법 행위를 관계 당국에 신고하는 것이 포함되며, 이에 국한되지 않습니다."
			],
			[
				"7. 약관 변경",
				"당사는 언제든지 본 이용약관을 변경할 권리를 보유합니다. 모든 변경 사항은 개정된 이용약관이 게시되는 즉시 효력이 발생합니다. 변경 후에도 봇을 계속 이용하면 변경된 이용약관에 동의한 것으로 간주됩니다."
			],
			[
				"8. 이용 해지",
				"당사는 본 이용약관을 위반하거나 다른 봇 이용자, 당사 또는 제3자에게 해롭다고 판단되는 행위, 또는 기타 어떠한 이유로든 당사의 단독 재량에 따라 사전 통지 없이 귀하의 봇 접근을 해지하거나 정지할 권리를 보유합니다."
			],
			[
				"9. 보증의 부인",
				"봇은 명시적이든 묵시적이든 어떠한 종류의 보증도 없이 \"있는 그대로\" 및 \"이용 가능한 상태로\" 제공됩니다. 당사는 봇이 중단되지 않거나, 오류가 없거나, 바이러스 또는 기타 유해한 요소가 없음을 보증하지 않습니다."
			],
			[
				"10. 책임의 제한",
				"어떠한 경우에도 봇의 제작자 또는 운영자는 귀하의 봇 이용으로 인해 또는 이와 관련하여 발생하는 간접적, 부수적, 특별, 결과적 또는 징벌적 손해에 대해 책임을 지지 않습니다."
			],
			[
				"11. 준거법",
				"본 이용약관은 법률 충돌 원칙과 관계없이 홍콩 법률에 따라 규율되고 해석됩니다."
			]
		],
		"closing": "Amhra Discord 음악 봇을 이용함으로써 귀하는 본 이용약관을 읽고 이해했으며 이에 구속되는 것에 동의함을 인정합니다."
	},
	"zhTw": {
		"title": "Amhra Discord 音樂機器人服務條款",
		"sections": [
			[
				"1. 接受條款",
				"使用 Amhra Discord 音樂機器人（下稱「本機器人」）即表示你同意受本服務條款約束。如你不同意本條款，則不得使用本機器人。"
			],
			[
				"2. 遵守法律",
				"你同意在遵守所有適用的當地法律及規例下使用本機器人。你須自行負責確保你對本機器人的使用不違反任何法律或規例。你同意為自己的行為承擔一切責任及後果。"
			],
			[
				"3. 內容限制",
				"透過本機器人播放的所有歌曲均須遵守版權法及其他適用法律。你必須擁有透過本機器人播放任何內容的合法權利。本機器人不得用於播放任何違法、冒犯性或侵犯他人權利的內容。"
			],
			[
				"4. 記錄與監察",
				"為作診斷用途，訊息及語音狀態可能會被記錄及監察。使用本機器人即表示你同意此等記錄及監察。你可在 Discord 設定中拒絕授予權限以停止被監察，但這樣做可能會令你使用服務的權限受到限制。"
			],
			[
				"5. 用戶責任",
				"你須就你對本機器人的使用及透過本機器人播放的任何內容承擔全部責任。你同意就因你使用本機器人而引起的任何申索、損害或法律行動，向本機器人的創作者及營運者作出彌償，並使其免受損害。"
			],
			[
				"6. 採取法律行動的權利",
				"我們保留對任何違反本服務條款或任何適用法律的用戶採取法律行動的權利，包括但不限於向有關當局舉報違法活動。"
			],
			[
				"7. 條款修改",
				"我們保留隨時修改本服務條款的權利。任何修改將於經修訂的服務條款發佈後即時生效。你繼續使用本機器人即表示你接受經修改的服務條款。"
			],
			[
				"8. 終止",
				"對於我們認為違反本服務條款，或對本機器人其他用戶、我們或第三方有害的行為，或基於任何其他原因，我們保留全權酌情決定終止或暫停你使用本機器人的權利，而無須事先通知。"
			],
			[
				"9. 免責聲明",
				"本機器人按「現狀」及「現有」基礎提供，不附帶任何明示或默示的保證。我們不保證本機器人不會中斷、沒有錯誤，或不含病毒或其他有害成分。"
			],
			[
				"10. 責任限制",
				"在任何情況下，本機器人的創作者或營運者均不會就因你使用本機器人而引起或與之相關的任何間接、附帶、特殊、後果性或懲罰性損害承擔責任。"
			],
			[
				"11. 管轄法律",
				"本服務條款受香港法律管轄，並按其詮釋，而不考慮其法律衝突原則。"
			]
		],
		"closing": "使用 Amhra Discord 音樂機器人，即表示你確認已閱讀、理解並同意受本服務條款約束。"
	}
}
