import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  type Client,
  type Guild,
  type GuildMember,
  type Interaction,
  type TextChannel,
} from 'discord.js';

const staffRoleNames = new Set([
  'owner', 'management', 'manager', 'admin', 'administrator',
  'moderator', 'guildnest moderator', 'guildnest staff', 'support team',
]);

export const featureCommands = [
  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Issue a recorded staff warning to a member.')
    .addUserOption((o) => o.setName('member').setDescription('Member to warn').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason for the warning').setMaxLength(900).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Temporarily timeout a member.')
    .addUserOption((o) => o.setName('member').setDescription('Member to timeout').setRequired(true))
    .addIntegerOption((o) => o.setName('minutes').setDescription('Duration in minutes (1–40320)').setMinValue(1).setMaxValue(40320).setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason for the timeout').setMaxLength(900).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Remove a member from the server.')
    .addUserOption((o) => o.setName('member').setDescription('Member to kick').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason for the kick').setMaxLength(900).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member from the server.')
    .addUserOption((o) => o.setName('member').setDescription('Member to ban').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason for the ban').setMaxLength(900).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
  new SlashCommandBuilder()
    .setName('application-panel')
    .setDescription('Post or refresh the GuildNest application panel in this channel.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName('logs-status')
    .setDescription('Check which activity and moderation log channels NestMate can use.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
].map((command) => command.toJSON());

const findTextChannel = (guild: Guild, envName: string, names: string[]): TextChannel | undefined => {
  const configuredId = process.env[envName];
  const configured = configuredId ? guild.channels.cache.get(configuredId) : undefined;
  if (configured?.type === ChannelType.GuildText) return configured;
  return guild.channels.cache.find((channel): channel is TextChannel =>
    channel.type === ChannelType.GuildText && names.includes(channel.name.toLowerCase()),
  );
};

const isStaffOnlyChannel = (guild: Guild, channel: TextChannel): boolean => {
  if (channel.permissionsFor(guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel)) return false;
  for (const role of guild.roles.cache.values()) {
    if (role.id === guild.roles.everyone.id || role.permissions.has(PermissionFlagsBits.Administrator) ||
        staffRoleNames.has(role.name.toLowerCase())) continue;
    if (channel.permissionsFor(role)?.has(PermissionFlagsBits.ViewChannel)) return false;
  }
  for (const overwrite of channel.permissionOverwrites.cache.values()) {
    if (overwrite.type === 1 && overwrite.id !== guild.members.me?.id && overwrite.allow.has(PermissionFlagsBits.ViewChannel)) {
      const member = guild.members.cache.get(overwrite.id);
      if (!member || !member.roles.cache.some((role) => staffRoleNames.has(role.name.toLowerCase())) &&
          !member.permissions.has(PermissionFlagsBits.Administrator)) return false;
    }
  }
  return true;
};

const sendLog = async (guild: Guild, embed: EmbedBuilder, envName: string, names: string[]) => {
  const channel = findTextChannel(guild, envName, names);
  if (!channel) {
    console.warn(`GuildNest log not delivered in ${guild.name}: set ${envName} or create #${names[0]}.`);
    return false;
  }
  await channel.send({ embeds: [embed] });
  return true;
};

const auditEmbed = (title: string, color: number, description: string) =>
  new EmbedBuilder().setColor(color).setTitle(title).setDescription(description.slice(0, 4000))
    .setTimestamp().setFooter({ text: 'NestMate · GuildNest audit record' });

const canModerateTarget = (actor: GuildMember, target: GuildMember, bot: GuildMember | null): string | null => {
  if (target.id === actor.id) return 'You cannot moderate yourself.';
  if (target.id === actor.guild.ownerId) return 'The server owner cannot be moderated by this bot.';
  if (target.id === bot?.id) return 'NestMate cannot moderate itself.';
  if (actor.id !== actor.guild.ownerId && actor.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
    return 'Your highest role must be above the target member’s highest role.';
  }
  if (!bot || bot.roles.highest.comparePositionTo(target.roles.highest) <= 0) {
    return 'NestMate’s highest role must be above the target member’s highest role.';
  }
  return null;
};

const applicationModal = () => new ModalBuilder()
  .setCustomId('guildnest:application:submit')
  .setTitle('GuildNest Application')
  .addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId('position').setLabel('What are you applying for?')
        .setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true),
    ),
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId('experience').setLabel('Relevant experience')
        .setStyle(TextInputStyle.Paragraph).setMaxLength(900).setRequired(true),
    ),
    new ActionRowBuilder<TextInputBuilder>().addComponents(
      new TextInputBuilder().setCustomId('reason').setLabel('Why should we choose you?')
        .setStyle(TextInputStyle.Paragraph).setMaxLength(900).setRequired(true),
    ),
  );

const applicationPanel = () => new EmbedBuilder()
  .setColor(0xFF8A3D)
  .setTitle('GuildNest Applications')
  .setDescription('Interested in joining the team? Submit an application below. Staff will review it and contact you with a decision. Please provide honest and complete answers.')
  .setFooter({ text: 'NestMate · GuildNest recruitment' });

const applicationPanelRow = () => new ActionRowBuilder<ButtonBuilder>().addComponents(
  new ButtonBuilder().setCustomId('guildnest:application:open').setLabel('Apply now').setEmoji('📝').setStyle(ButtonStyle.Primary),
);

const isStaffReviewer = (interaction: Interaction): boolean => {
  if (!interaction.inGuild() || !interaction.memberPermissions) return false;
  if (interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild) ||
      interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) return true;
  const member = interaction.member;
  if (!member || !('roles' in member) || Array.isArray(member.roles)) return false;
  return member.roles.cache.some((role) => staffRoleNames.has(role.name.toLowerCase()));
};

export async function handleFeatureInteraction(interaction: Interaction): Promise<boolean> {
  if (interaction.isChatInputCommand()) {
    const guild = interaction.guild;
    if (!guild) {
      if (['warn', 'timeout', 'kick', 'ban', 'application-panel', 'logs-status'].includes(interaction.commandName)) {
        await interaction.reply({ content: 'Use this command inside a GuildNest server.', flags: MessageFlags.Ephemeral });
        return true;
      }
      return false;
    }

    if (interaction.commandName === 'application-panel') {
      const channel = interaction.channel;
      if (!channel || channel.type !== ChannelType.GuildText) {
        await interaction.reply({ content: 'Run this command in a server text channel.', flags: MessageFlags.Ephemeral });
        return true;
      }
      const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
      const existing = recent?.find((message) => message.author.id === interaction.client.user?.id &&
        message.embeds.some((embed) => embed.title === 'GuildNest Applications'));
      if (existing) await existing.edit({ embeds: [applicationPanel()], components: [applicationPanelRow()] });
      else await channel.send({ embeds: [applicationPanel()], components: [applicationPanelRow()] });
      await interaction.reply({ content: existing ? '✅ Existing application panel refreshed.' : '✅ Application panel posted.', flags: MessageFlags.Ephemeral });
      return true;
    }

    if (interaction.commandName === 'logs-status') {
      const activity = findTextChannel(guild, 'ACTIVITY_LOG_CHANNEL_ID', ['server-logs', 'activity-logs', 'discord-logs', 'logs']);
      const moderationCandidate = findTextChannel(guild, 'MODERATION_LOG_CHANNEL_ID', ['moderation-logs', 'mod-logs', 'staff-logs']);
      const moderation = moderationCandidate && isStaffOnlyChannel(guild, moderationCandidate) ? moderationCandidate : undefined;
      const applications = findTextChannel(guild, 'APPLICATIONS_CHANNEL_ID', ['staff-applications', 'applications', 'application-review']);
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0x5865F2).setTitle('GuildNest Logging & Applications')
          .addFields(
            { name: 'Activity log', value: activity ? `Ready: <#${activity.id}>` : 'Not configured — create #server-logs or set ACTIVITY_LOG_CHANNEL_ID.' },
            { name: 'Moderation log', value: moderation ? `Ready: <#${moderation.id}>` : 'Not configured — create #moderation-logs or set MODERATION_LOG_CHANNEL_ID.' },
            { name: 'Application review', value: applications && isStaffOnlyChannel(guild, applications)
              ? `Ready and private: <#${applications.id}>`
              : 'Not ready — create a staff-only #staff-applications channel or set APPLICATIONS_CHANNEL_ID.' },
          )],
        flags: MessageFlags.Ephemeral,
      });
      return true;
    }

    if (['warn', 'timeout', 'kick', 'ban'].includes(interaction.commandName)) {
      const permission = interaction.commandName === 'warn' || interaction.commandName === 'timeout'
        ? PermissionFlagsBits.ModerateMembers
        : interaction.commandName === 'kick' ? PermissionFlagsBits.KickMembers : PermissionFlagsBits.BanMembers;
      if (!interaction.memberPermissions?.has(permission)) {
        await interaction.reply({ content: 'You do not have the Discord permission required for this action.', flags: MessageFlags.Ephemeral });
        return true;
      }
      const user = interaction.options.getUser('member', true);
      const reason = interaction.options.getString('reason', true).trim();
      const target = await guild.members.fetch(user.id).catch(() => null);
      if (!target) {
        await interaction.reply({ content: 'That user is not currently a member of this server.', flags: MessageFlags.Ephemeral });
        return true;
      }
      const actor = await guild.members.fetch(interaction.user.id);
      const issue = canModerateTarget(actor, target, guild.members.me);
      if (issue) {
        await interaction.reply({ content: issue, flags: MessageFlags.Ephemeral });
        return true;
      }
      const moderationLog = findTextChannel(guild, 'MODERATION_LOG_CHANNEL_ID', ['moderation-logs', 'mod-logs', 'staff-logs']);
      const botLogPermissions = moderationLog && guild.members.me ? moderationLog.permissionsFor(guild.members.me) : null;
      if (!moderationLog || !isStaffOnlyChannel(guild, moderationLog) ||
          !botLogPermissions?.has(PermissionFlagsBits.ViewChannel) ||
          !botLogPermissions.has(PermissionFlagsBits.SendMessages) ||
          !botLogPermissions.has(PermissionFlagsBits.EmbedLinks)) {
        await interaction.reply({ content: 'Moderation actions are paused until NestMate can verify a private #moderation-logs channel with View Channel, Send Messages, and Embed Links access. Create that staff-only channel or set MODERATION_LOG_CHANNEL_ID.', flags: MessageFlags.Ephemeral });
        return true;
      }

      if (interaction.commandName === 'warn') {
        await sendLog(guild, auditEmbed('⚠️ Member Warned', 0xF1C40F,
          `**Member:** <@${target.id}> (${target.user.tag})\n**Moderator:** <@${actor.id}>\n**Reason:** ${reason}`),
          'MODERATION_LOG_CHANNEL_ID', ['moderation-logs', 'mod-logs', 'staff-logs']);
        await target.send({ embeds: [auditEmbed('GuildNest Staff Warning', 0xF1C40F, `You received a warning in **${guild.name}**.\n**Reason:** ${reason}`)] }).catch(() => null);
        await interaction.reply({ content: `⚠️ Warning recorded for <@${target.id}>. Ensure #moderation-logs (or your configured moderation log) is available for the audit record.`, flags: MessageFlags.Ephemeral });
        return true;
      }

      if (interaction.commandName === 'timeout') {
        const minutes = interaction.options.getInteger('minutes', true);
        if (!guild.members.me?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
          await interaction.reply({ content: 'NestMate needs the Moderate Members permission.', flags: MessageFlags.Ephemeral });
          return true;
        }
        await target.timeout(minutes * 60_000, reason);
        await sendLog(guild, auditEmbed('⏳ Member Timed Out', 0xE67E22,
          `**Member:** <@${target.id}> (${target.user.tag})\n**Duration:** ${minutes} minute(s)\n**Moderator:** <@${actor.id}>\n**Reason:** ${reason}`),
          'MODERATION_LOG_CHANNEL_ID', ['moderation-logs', 'mod-logs', 'staff-logs']);
      } else if (interaction.commandName === 'kick') {
        if (!guild.members.me?.permissions.has(PermissionFlagsBits.KickMembers)) {
          await interaction.reply({ content: 'NestMate needs the Kick Members permission.', flags: MessageFlags.Ephemeral });
          return true;
        }
        await target.kick(reason);
        await sendLog(guild, auditEmbed('👢 Member Kicked', 0xE67E22,
          `**Member:** ${target.user.tag} (${target.id})\n**Moderator:** <@${actor.id}>\n**Reason:** ${reason}`),
          'MODERATION_LOG_CHANNEL_ID', ['moderation-logs', 'mod-logs', 'staff-logs']);
      } else {
        if (!guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) {
          await interaction.reply({ content: 'NestMate needs the Ban Members permission.', flags: MessageFlags.Ephemeral });
          return true;
        }
        await target.ban({ reason, deleteMessageSeconds: 0 });
        await sendLog(guild, auditEmbed('🔨 Member Banned', 0xED4245,
          `**Member:** ${target.user.tag} (${target.id})\n**Moderator:** <@${actor.id}>\n**Reason:** ${reason}`),
          'MODERATION_LOG_CHANNEL_ID', ['moderation-logs', 'mod-logs', 'staff-logs']);
      }
      await interaction.reply({ content: `✅ ${interaction.commandName} completed for <@${target.id}> and logged when a moderation log channel is configured.`, flags: MessageFlags.Ephemeral });
      return true;
    }
    return false;
  }

  if (interaction.isButton() && interaction.customId === 'guildnest:application:open') {
    await interaction.showModal(applicationModal());
    return true;
  }

  if (interaction.isModalSubmit() && interaction.customId === 'guildnest:application:submit') {
    const guild = interaction.guild;
    if (!guild) {
      await interaction.reply({ content: 'Submit this application inside the GuildNest server.', flags: MessageFlags.Ephemeral });
      return true;
    }
    const destination = findTextChannel(guild, 'APPLICATIONS_CHANNEL_ID', ['staff-applications', 'applications', 'application-review']);
    if (!destination || !isStaffOnlyChannel(guild, destination)) {
      await interaction.reply({ content: 'Your application was not sent because I could not verify a staff-only application channel. Create a private #staff-applications channel or configure APPLICATIONS_CHANNEL_ID.', flags: MessageFlags.Ephemeral });
      return true;
    }
    const position = interaction.fields.getTextInputValue('position').trim();
    const experience = interaction.fields.getTextInputValue('experience').trim();
    const reason = interaction.fields.getTextInputValue('reason').trim();
    const embed = new EmbedBuilder().setColor(0xF1C40F).setTitle('📝 New GuildNest Application')
      .addFields(
        { name: 'Applicant', value: `<@${interaction.user.id}> (${interaction.user.tag})` },
        { name: 'Applying for', value: position.slice(0, 200) },
        { name: 'Experience', value: experience.slice(0, 1000) },
        { name: 'Why should we choose you?', value: reason.slice(0, 1000) },
        { name: 'Status', value: '🟡 Pending review' },
      ).setTimestamp().setFooter({ text: `guildnest-application:${interaction.user.id}` });
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`guildnest:application:decision:approve:${interaction.user.id}`).setLabel('Approve').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`guildnest:application:decision:deny:${interaction.user.id}`).setLabel('Decline').setStyle(ButtonStyle.Danger),
    );
    await destination.send({ embeds: [embed], components: [row] });
    await interaction.reply({ content: '✅ Your application was submitted privately to the staff review team.', flags: MessageFlags.Ephemeral });
    return true;
  }

  if (interaction.isButton() && interaction.customId.startsWith('guildnest:application:decision:')) {
    if (!isStaffReviewer(interaction)) {
      await interaction.reply({ content: 'Only authorized staff can review applications.', flags: MessageFlags.Ephemeral });
      return true;
    }
    const [, , , decision, applicantId] = interaction.customId.split(':');
    if (!['approve', 'deny'].includes(decision) || !/^\d{17,20}$/.test(applicantId ?? '')) {
      await interaction.reply({ content: 'This application action is invalid.', flags: MessageFlags.Ephemeral });
      return true;
    }
    const original = interaction.message.embeds[0];
    if (!original || !original.title?.includes('GuildNest Application')) {
      await interaction.reply({ content: 'The application record could not be verified.', flags: MessageFlags.Ephemeral });
      return true;
    }
    const currentStatus = original.fields.find((field) => field.name === 'Status')?.value ?? '';
    if (!currentStatus.includes('Pending')) {
      await interaction.reply({ content: 'This application has already been reviewed.', flags: MessageFlags.Ephemeral });
      return true;
    }
    const statusIndex = original.fields.findIndex((field) => field.name === 'Status');
    if (statusIndex < 0) {
      await interaction.reply({ content: 'The application status field is missing; this record cannot be changed.', flags: MessageFlags.Ephemeral });
      return true;
    }
    const updated = EmbedBuilder.from(original).spliceFields(
      statusIndex,
      1,
      { name: 'Status', value: decision === 'approve' ? `✅ Approved by <@${interaction.user.id}>` : `❌ Declined by <@${interaction.user.id}>` },
    );
    await interaction.update({ embeds: [updated], components: [] });
    const applicant = await interaction.client.users.fetch(applicantId).catch(() => null);
    if (applicant) await applicant.send(`Your GuildNest application in **${interaction.guild?.name ?? 'the server'}** was ${decision === 'approve' ? 'approved' : 'declined'} by the staff team.`).catch(() => null);
    return true;
  }
  return false;
}

export function registerActivityLogging(client: Client) {
  client.on('guildMemberAdd', (member) => {
    void sendLog(member.guild, auditEmbed('👋 Member Joined', 0x57F287,
      `**Member:** ${member.user.tag} (${member.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('guildMemberRemove', (member) => {
    void sendLog(member.guild, auditEmbed('👋 Member Left', 0x95A5A6,
      `**Member:** ${member.user.tag} (${member.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('guildBanAdd', (ban) => {
    void sendLog(ban.guild, auditEmbed('🔨 Member Banned', 0xED4245,
      `**Member:** ${ban.user.tag} (${ban.user.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('guildBanRemove', (ban) => {
    void sendLog(ban.guild, auditEmbed('🔓 Member Unbanned', 0x57F287,
      `**Member:** ${ban.user.tag} (${ban.user.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('channelCreate', (channel) => {
    if (!channel.isDMBased() && 'guild' in channel) void sendLog(channel.guild, auditEmbed('📁 Channel Created', 0x57F287,
      `**Channel:** ${channel.name} (${channel.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('channelDelete', (channel) => {
    if (!channel.isDMBased() && 'guild' in channel) void sendLog(channel.guild, auditEmbed('🗑️ Channel Deleted', 0xED4245,
      `**Channel:** ${channel.name} (${channel.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('roleCreate', (role) => {
    void sendLog(role.guild, auditEmbed('🏷️ Role Created', 0x57F287,
      `**Role:** ${role.name} (${role.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('channelUpdate', (oldChannel, newChannel) => {
    if (!newChannel.isDMBased() && 'guild' in newChannel && oldChannel.name !== newChannel.name) void sendLog(newChannel.guild, auditEmbed('✏️ Channel Updated', 0x3498DB,
      `**Before:** ${oldChannel.name} (${oldChannel.id})\\n**After:** ${newChannel.name} (${newChannel.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('roleUpdate', (oldRole, newRole) => {
    if (oldRole.name !== newRole.name) void sendLog(newRole.guild, auditEmbed('✏️ Role Updated', 0x3498DB,
      `**Before:** ${oldRole.name} (${oldRole.id})\\n**After:** ${newRole.name} (${newRole.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('roleDelete', (role) => {
    void sendLog(role.guild, auditEmbed('🗑️ Role Deleted', 0xED4245,
      `**Role:** ${role.name} (${role.id})`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('voiceStateUpdate', (oldState, newState) => {
    const member = newState.member ?? oldState.member;
    const guild = newState.guild;
    if (member && oldState.channelId !== newState.channelId) void sendLog(guild, auditEmbed('🔊 Voice Activity', 0x3498DB,
      `**Member:** <@${member.id}>\\n**From:** ${oldState.channelId ? `<#${oldState.channelId}>` : 'Not connected'}\\n**To:** ${newState.channelId ? `<#${newState.channelId}>` : 'Disconnected'}`), 'ACTIVITY_LOG_CHANNEL_ID',
      ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('messageDelete', (message) => {
    if (message.guild) void sendLog(message.guild, auditEmbed('🗑️ Message Deleted', 0xE67E22,
      `**Channel:** <#${message.channelId}>\n**Author:** ${message.author?.tag ?? 'Unknown'} (${message.author?.id ?? 'unknown'})\nMessage content is not copied into the log.`),
      'ACTIVITY_LOG_CHANNEL_ID', ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
  });
  client.on('messageUpdate', (oldMessage, newMessage) => {
    if (newMessage.guild && !oldMessage.partial && !newMessage.partial && oldMessage.content !== newMessage.content) {
      void sendLog(newMessage.guild, auditEmbed('✏️ Message Edited', 0x3498DB,
        `**Channel:** <#${newMessage.channelId}>\n**Author:** ${newMessage.author.tag} (${newMessage.author.id})\nMessage content is not copied into the log.`),
        'ACTIVITY_LOG_CHANNEL_ID', ['server-logs', 'activity-logs', 'discord-logs', 'logs']).catch(console.error);
    }
  });
}
