import Gio from 'gi://Gio';
import System from 'system';

const [argument, ...args] = ARGV;
const command = argument === '--help' || argument === '-h' ? 'help' : argument;
if (command !== undefined && !command.startsWith('-')) {
	const { runCli } = await import('./cli.ts');
	System.exit(await runCli(command, args));
}

// loaded on demand so that commands work without GTK and a display
const { Application } = await import('./ui/application.ts');
const application = new Application({
	applicationId: 'dev.oomfware.Doorstep',
	flags: Gio.ApplicationFlags.DEFAULT_FLAGS,
});

// a plain `run` would block the promise queue, since this module is already waiting on an import
await application.runAsync(ARGV);
