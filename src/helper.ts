#!/usr/bin/gjs -m
import Gio from 'gi://Gio';
import System from 'system';

import { performRequest } from './apply/perform-request.ts';
import { parseRequest } from './apply/requests.ts';
import { getErrorMessage } from './lib/errors.ts';

// runs as root. everything it needs arrives on stdin, so it never opens a path chosen by the caller
try {
	const [, contents] = Gio.File.new_for_path('/dev/stdin').load_contents(null);
	performRequest({ root: '/', request: parseRequest(new TextDecoder().decode(contents)) });
} catch (error) {
	printerr(getErrorMessage(error));
	System.exit(1);
}
