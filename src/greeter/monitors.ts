/** Path where GNOME 49+ reads the system-wide monitor configuration, including for the login screen. */
export const MONITORS_FILE = '/etc/xdg/monitors.xml';

/**
 * Check whether a file looks like a monitor configuration.
 *
 * @param contents contents of the file
 * @returns whether it has the expected root element
 */
export const isMonitorConfiguration = (contents: string): boolean => contents.includes('<monitors');
