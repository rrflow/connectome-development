/** Whether this is a phone or a tablet, where there is no keyboard to show shortcuts for. */
export const isPhoneOrTablet = () =>
	/android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(navigator.userAgent);
