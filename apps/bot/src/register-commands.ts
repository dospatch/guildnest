import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { commands } from './commands.js';

const token = process.env.DISCORD_BOT_TOKEN ?? process.env.DISCORD_TOKEN;
const applicationId = process.env.DISCORD_APPLICATION_ID;
const guildId = process.env.DISCORD_GUILD_ID;

if (!token || !applicationId) {
  throw new Error('Set DISCORD_BOT_TOKEN and DISCORD_APPLICATION_ID in your local environment.');
}

const names = commands.map((command) => command.name);
const duplicates = names.filter((name, index) => names.indexOf(name) !== index);
if (duplicates.length) {
  throw new Error(`Refusing to register duplicate slash command names: ${[...new Set(duplicates)].join(', ')}`);
}

const rest = new REST({ version: '10' }).setToken(token);

// Global commands are the only supported registration scope. Clear the
// optional development guild scope first so old guild commands cannot shadow
// or appear beside the canonical global command list.
if (guildId) {
  await rest.put(Routes.applicationGuildCommands(applicationId, guildId), { body: [] });
  console.log(`Cleared stale guild-specific commands from ${guildId}.`);
}

await rest.put(Routes.applicationCommands(applicationId), { body: commands });
console.log(`Registered ${commands.length} unique global commands.`);
