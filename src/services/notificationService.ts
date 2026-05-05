/**
 * Service to handle web notifications for daily reminders.
 */

export const requestNotificationPermission = async () => {
  if (!('Notification' in window)) {
    console.error('This browser does not support desktop notification');
    return false;
  }

  if (Notification.permission === 'granted') {
    return true;
  }

  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }

  return false;
};

export const scheduleReminders = () => {
  if (Notification.permission !== 'granted') return;

  const checkReminders = () => {
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const seconds = now.getSeconds();

    // Check at 9:00:00 AM and 9:00:00 PM
    if ((hours === 9 || hours === 21) && minutes === 0 && seconds === 0) {
      new Notification('SpendWise Reminder', {
        body: 'Time to log your daily expenses!',
        icon: '/favicon.ico', // Fallback to favicon
      });
    }
  };

  // Check every second
  return setInterval(checkReminders, 1000);
};
