// Shared, concise setting guidance. Explicit schema descriptions take precedence.
const descriptions = {
 "Wait for membership screening":"Assign human roles only after the member accepts the server membership rules. Nexus never bypasses screening.",
 "Role assignment delay (seconds)":"Wait this many seconds after joining or completing membership screening before assigning human roles.",
 "Additional human roles":"Optional roles assigned to human members alongside the primary join role.",
 'Enable slash commands':'Allow members to invoke registered Discord slash commands.',
 'Enable text commands (hybrid)':'Accept supported text commands through the configured prefix.',
 'Enable feature':'Enable processing for this module; saved settings are retained when disabled.',
 'Linked voice channel':'Create a private temporary text channel for each member who joins this voice channel.',
 'Text channel category':'Choose the category where linked text channels are created.',
 'Birthday role':'Assign this role on a registered member’s birthday and remove it the following day.',
 'Birthday announcement channel':'Choose the channel where scheduled birthday announcements are posted.',
 'Birthday setup message':'Compose the persistent message that contains birthday registration and viewing buttons.',
 'Nickname action':'Keep the current nickname, apply a custom value or restore the default.',
 'Avatar action':'Keep, replace or reset the bot avatar.',
 'Banner action':'Keep, replace or reset the bot banner.',
 'About Me action':'Keep, update or reset the bot biography.',
 'About Me':'Write a short biography for the bot profile.',
 'Display name style action':'Keep the current name style, apply a supported style or reset it.',
 'Display name font':'Select the supported typeface for the bot name.',
 'Display name effect':'Choose a supported visual treatment for the bot name.',
 'Attach image to welcome message':'Include the generated member card in the channel welcome.',
 'Attach image to welcome DM':'Include the generated member card in the private welcome.',
 'Auto-delete after close (minutes)':'Delete a closed private ticket after this delay; 0 disables deletion.',
 'Mention staff on open':'Notify the support roles assigned to this ticket panel.',
 'Closure reason':'Record the reason in the final ticket summary.',
 'Panel name':'Identify a saved panel in the dashboard and its opening controls.',
 'Card delivery':'Choose whether the image appears inside an embed, as an attachment or in a separate message.',
 'Card artwork':'Choose how the generated card image is composed.',
 'Show member avatar':'Include the member’s Discord avatar in the rendered image.',
 'Avatar placement':'Select where the member avatar appears on the card.',
 'Avatar shape':'Select the avatar crop shape.',
 'Font family':'Choose a typeface for text rendered onto the image.',
 'Text alignment':'Align card text within its layout.',
 'Text shadow':'Add a shadow to improve text legibility over the image.',
 'Use the channel welcome message':'Reuse the channel welcome content rather than defining a separate DM.',
 'Use channel message for DM':'Reuse the configured channel message in the private notification.',
 'Send private message':'Deliver a direct message when the event occurs, when Discord allows it.',
 'Generate member card':'Render a personalized image for this event.',
 'Keyword':'Enter the text that activates the response.',
 'Match type':'Choose how incoming text is compared with the trigger.',
 'Case sensitive':'Distinguish uppercase and lowercase characters when matching.',
 'Message ID':'Enter the Discord ID of the message used by this feature.',
 'Unicode reaction emoji':'Enter the standard emoji used for this reaction.',
 'Require different consecutive users':'Prevent one member from posting successive counts.',
 'Reset on wrong number':'Restart the sequence after an incorrect count.',
 'Check default avatars':'Include default avatars as one of the raid detection signals.',
 'Join wave response':'Choose the action when unusually many members join.',
 'Challenge instructions':'Explain how members complete the verification challenge.',
 'Require short arithmetic challenge':'Ask members to solve an arithmetic question during verification.',
 'Action':'Choose what happens when the rule matches.',
 'Delivery method':'Select how the logging message is delivered.',
 'Customize default log messages':'Enable custom templates for default event messages.',
 'Notify users privately':'Send eligible moderation notices by direct message.',
 'Track weekly and monthly XP rankings':'Keep separate experience rankings for weekly and monthly periods.',
 'Enable additional level reward rules':'Apply configured rewards when members reach the required levels.',
 'Currency symbol':'Set the symbol displayed next to economy balances.',
 'Enable transfers':'Allow eligible members to transfer currency.',
 'Enable wealth rankings':'Display account balance rankings.',
 'YouTube channel ID':'Enter the identifier of the YouTube channel to monitor.',
 'Twitch login':'Enter the Twitch account login to monitor.',
 'Enable daily':'Allow daily reward claims.',
 'Enable weekly':'Allow weekly reward claims.',
 'Enable monthly':'Allow monthly reward claims.',
 'Enable work':'Allow members to claim work earnings.',
 'Enable begging rewards':'Allow the begging command to award currency.',
 'Enable digging rewards':'Allow the digging command to award currency.',
 'Award rare loot box on milestone':'Award a rare loot box when the configured milestone is reached.',
 'Reward successful member commands':'Grant earnings after eligible commands complete successfully.',
 'Reward eligible chat messages':'Grant earnings for qualifying messages.',
 'Reward active voice participation':'Grant earnings for qualifying voice activity.',
};
Object.assign(descriptions,{
 'Message XP rate':'Scale the experience earned from qualifying messages without changing their cooldown.',
 'Reset experience when a member leaves':'Delete message, voice and period XP when a member leaves. Rejoining starts at zero.',
 'Role eligibility':'Choose whether selected roles are excluded from XP or are the only eligible roles.',
 'Channel eligibility':'Choose whether selected channels are excluded from XP or are the only eligible channels.',
 'XP roles':'Choose member roles used by the eligibility rule above.',
 'XP channels':'Choose text and voice channels used by the eligibility rule above.',
 'Earn voice XP':'Award experience for each eligible minute spent in voice.',
 'Voice progression mode':'Combined adds voice XP to message levels. Separate keeps an independent voice balance and reward rules.',
 'Minimum voice XP per minute (-1 uses legacy amount)':'Lower end of the random voice award. Set both bounds to -1 to retain the previous fixed rate.',
 'Maximum voice XP per minute (-1 uses legacy amount)':'Upper end of the random voice award. Must be at least the minimum.',
 'Ignore muted members':'Members who are self-muted or server-muted do not earn voice XP.',
 'Ignore deafened members':'Members who are self-deafened or server-deafened do not earn voice XP.',
 'Ignore AFK channel':'Time in the configured AFK channel does not earn voice XP.',
 'Minimum active participants':'Minimum number of non-bot participants required in the voice channel.',
 'Stack reward roles':'Keep all qualified reward roles. Turn off to keep only the highest qualified level reward.',
 'Remove reward roles on level down':'Remove bot-assigned rewards when a member no longer meets the required level.',
 'Bonus XP roles':'Members with any selected role receive the configured XP multiplier.',
 'Bonus XP channels':'Messages and eligible voice minutes in selected channels receive the multiplier.',
 'Bonus XP percent':'150% means 1.5× normal XP. Matching both a role and a channel applies the bonus only once.',
 'Record messages':'Count message events, member and channel identifiers, without storing message contents.',
 'Record voice time':'Count connected voice minutes per member and channel.',
 'Record joins and leaves':'Record member arrivals, departures and periodic actual member-count snapshots.',
 'Exclude bots':'Do not count bot-generated message, voice or membership events.',
 'Channel coverage':'Choose every channel, all except selected channels or only selected channels and categories.',
 'Member coverage':'Choose all members, exclude selected roles, or count only members with selected roles.',
 'Selected member roles':'Role filters apply to future events, not previously recorded activity.',
 'Reporting time zone':'Enter an IANA zone, such as Asia/Kolkata. Daily and hourly dashboard statistics use this zone.',
 'Default bot command period':'Select the time span used for detailed statistics, activity and ranking views in Discord.'
});
export function fieldHelp(label,type,options={}){
 if(options.description)return options.description;
 if(descriptions[label])return descriptions[label];
 const l=label.toLowerCase();
 if(/exclude|exempt|ignore|bypass|trusted|whitelist/.test(l))return 'Matching members or channels are exempt from this feature.';
 if(/restrict|blacklist|blocked|deny/.test(l))return 'Apply the restriction to matching members or channels.';
 if(/reward role|verified role|automatic role|quarantine role/.test(l))return 'Assign this role when the configured condition is met.';
 if(/log channel|destination|announcement channel/.test(l))return 'Choose where Nexus delivers these messages.';
 if(['channel','channels','log_destination','log_channels','voice','category','forum'].includes(type))return 'Choose the Discord '+(type==='category'?'category':type==='voice'?'voice channel':type==='forum'?'forum':type.endsWith('s')?'channels':'channel')+' used by this feature.';
 if(['role','roles','staff_roles','optional_role'].includes(type))return 'Choose the roles associated with this rule.';
 if(/cooldown/.test(l))return 'Minimum delay before this action can run again.';
 if(/threshold|minimum|maximum|limit/.test(l))return 'Set the '+(/minimum/.test(l)?'lower':/maximum|limit/.test(l)?'upper':'activation')+' boundary for this behavior.';
 if(/duration|interval|timeout|delay|expiry|retention/.test(l))return 'Controls how long this behavior lasts or when it repeats.';
 if(/prefix/.test(l))return 'Text added before the generated content or command.';
 if(/template|format/.test(l))return 'Set the pattern used when generating this value.';
 if(/url|link/.test(l))return 'Enter a valid HTTPS address.';
 if(/timestamp/.test(l))return 'Display the time associated with the event.';
 if(/attachment/.test(l))return 'Include attachment details when the source contains files.';
 if(/actor/.test(l))return 'Include the responsible account when it can be identified.';
 if(/enable|allow|include|show|display|send|notify|require|disable/.test(l)&&type==='boolean')return 'Enable this behavior when the feature runs.';
 if(type==='boolean'&&/changes|updates|joins|leaves|edits\/deletes|transactions/.test(l))return 'Record matching events when this option is enabled.';
 if(type==='boolean')return 'Turn this option on or off.';
 if(type==='number'&&options.min!==undefined)return 'Accepted range: '+options.min+'–'+options.max+'.';
 if(type==='select')return 'Choose the behavior that best matches your configuration.';
 if(/title|name|label/.test(l))return 'Set the text displayed in this element.';
 return 'Configure this setting for your server.';
}
