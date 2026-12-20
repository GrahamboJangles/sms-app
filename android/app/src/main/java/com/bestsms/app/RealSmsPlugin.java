package com.bestsms.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.provider.ContactsContract;
import android.provider.Telephony;
import android.telephony.SmsManager;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Bridges the web UI to the Android device's real SMS/MMS provider and the
 * contacts database. Local to this app (no third-party plugin dependencies).
 */
@CapacitorPlugin(
    name = "RealSms",
    permissions = {
        @Permission(
            strings = { Manifest.permission.READ_SMS, Manifest.permission.SEND_SMS },
            alias = "sms"
        ),
        @Permission(strings = { Manifest.permission.READ_CONTACTS }, alias = "contacts")
    }
)
public class RealSmsPlugin extends Plugin {

    private static final Uri SMS_URI = Telephony.Sms.CONTENT_URI;
    private static final Uri MMS_URI = Uri.parse("content://mms");
    private static final Uri MMS_PART_URI = Uri.parse("content://mms/part");

    private final Map<String, String[]> contactCache = new HashMap<>();
    private final Map<String, String> photoCache = new HashMap<>();

    private static class Msg {
        String id;
        long threadId;
        String address;
        String body;
        long date;
        boolean mine;
        boolean unread;
        String image;
    }

    private static class ThreadAcc {
        long id;
        String address;
        long lastDate;
        String snippet;
        boolean lastMine;
        boolean hasImage;
        int unread;
    }

    private boolean granted(String alias) {
        return getPermissionState(alias) == com.getcapacitor.PermissionState.GRANTED;
    }

    // ---------------------------------------------------------------- threads

    @PluginMethod
    public void getThreads(PluginCall call) {
        if (!granted("sms")) {
            call.reject("SMS permission not granted");
            return;
        }
        ContentResolver cr = getContext().getContentResolver();
        Map<Long, ThreadAcc> map = new LinkedHashMap<>();

        // SMS
        String[] smsProj = { "_id", "thread_id", "address", "body", "date", "type", "read" };
        try (Cursor c = cr.query(SMS_URI, smsProj, "type != 3", null, "date ASC")) {
            if (c != null) {
                while (c.moveToNext()) {
                    long threadId = c.getLong(1);
                    if (threadId <= 0) continue;
                    String address = c.getString(2);
                    String body = c.getString(3);
                    long date = c.getLong(4);
                    int type = c.getInt(5);
                    boolean unread = c.getInt(6) == 0 && type == Telephony.Sms.MESSAGE_TYPE_INBOX;
                    boolean mine = type != Telephony.Sms.MESSAGE_TYPE_INBOX;
                    ThreadAcc acc = map.get(threadId);
                    if (acc == null) {
                        acc = new ThreadAcc();
                        acc.id = threadId;
                        map.put(threadId, acc);
                    }
                    if (acc.address == null && address != null && !address.isEmpty()) acc.address = address;
                    if (unread) acc.unread++;
                    if (date >= acc.lastDate) {
                        acc.lastDate = date;
                        acc.snippet = body == null ? "" : body;
                        acc.lastMine = mine;
                        acc.hasImage = false;
                    }
                }
            }
        } catch (Exception ignored) {}

        // MMS
        String[] mmsProj = { "_id", "thread_id", "date", "msg_box", "read" };
        try (Cursor c = cr.query(MMS_URI, mmsProj, "msg_box != 3", null, "date ASC")) {
            if (c != null) {
                while (c.moveToNext()) {
                    long id = c.getLong(0);
                    long threadId = c.getLong(1);
                    if (threadId <= 0) continue;
                    long date = c.getLong(2) * 1000L;
                    int box = c.getInt(3);
                    boolean unread = c.getInt(4) == 0 && box == 1;
                    boolean mine = box != 1;
                    ThreadAcc acc = map.get(threadId);
                    if (acc == null) {
                        acc = new ThreadAcc();
                        acc.id = threadId;
                        map.put(threadId, acc);
                    }
                    if (unread) acc.unread++;
                    if (date >= acc.lastDate) {
                        // Only decode MMS parts for the newest message in a
                        // thread; older attachments aren't needed for previews.
                        MmsContent content = readMmsParts(cr, id, false);
                        if (acc.address == null) acc.address = mmsAddress(cr, id, mine);
                        acc.lastDate = date;
                        acc.snippet = content.text.isEmpty() ? (content.hasImage ? "Photo" : "") : content.text;
                        acc.lastMine = mine;
                        acc.hasImage = content.hasImage;
                    } else if (acc.address == null) {
                        acc.address = mmsAddress(cr, id, mine);
                    }
                }
            }
        } catch (Exception ignored) {}

        List<ThreadAcc> threads = new ArrayList<>(map.values());
        Collections.sort(threads, (a, b) -> Long.compare(b.lastDate, a.lastDate));

        JSArray out = new JSArray();
        for (ThreadAcc acc : threads) {
            String address = acc.address == null ? "" : acc.address;
            String[] contact = lookupContact(cr, address, 96);
            JSObject o = new JSObject();
            o.put("id", acc.id);
            o.put("address", address);
            o.put("name", contact[0] == null ? (address.isEmpty() ? "Unknown" : address) : contact[0]);
            if (contact[1] != null) o.put("photo", contact[1]);
            o.put("snippet", acc.snippet == null ? "" : acc.snippet);
            o.put("time", acc.lastDate);
            o.put("mine", acc.lastMine);
            o.put("hasImage", acc.hasImage);
            o.put("unread", acc.unread);
            out.put(o);
        }
        JSObject ret = new JSObject();
        ret.put("threads", out);
        call.resolve(ret);
    }

    // --------------------------------------------------------------- messages

    @PluginMethod
    public void getMessages(PluginCall call) {
        if (!granted("sms")) {
            call.reject("SMS permission not granted");
            return;
        }
        Object raw = call.getData().opt("threadId");
        long threadId;
        if (raw instanceof Number) {
            threadId = ((Number) raw).longValue();
        } else if (raw instanceof String) {
            try {
                threadId = Long.parseLong((String) raw);
            } catch (NumberFormatException e) {
                threadId = -1;
            }
        } else {
            threadId = -1;
        }
        if (threadId <= 0) {
            call.reject("threadId is required");
            return;
        }
        ContentResolver cr = getContext().getContentResolver();
        List<Msg> all = new ArrayList<>();
        String[] args = { String.valueOf(threadId) };

        String[] smsProj = { "_id", "thread_id", "address", "body", "date", "type", "read" };
        try (Cursor c = cr.query(SMS_URI, smsProj, "thread_id = ? AND type != 3", args, "date ASC")) {
            if (c != null) {
                while (c.moveToNext()) {
                    Msg m = new Msg();
                    m.id = "s" + c.getLong(0);
                    m.threadId = c.getLong(1);
                    m.address = c.getString(2);
                    m.body = c.getString(3) == null ? "" : c.getString(3);
                    m.date = c.getLong(4);
                    int type = c.getInt(5);
                    m.mine = type != Telephony.Sms.MESSAGE_TYPE_INBOX;
                    m.unread = c.getInt(6) == 0 && !m.mine;
                    all.add(m);
                }
            }
        } catch (Exception ignored) {}

        String[] mmsProj = { "_id", "thread_id", "date", "msg_box", "read" };
        try (Cursor c = cr.query(MMS_URI, mmsProj, "thread_id = ? AND msg_box != 3", args, "date ASC")) {
            if (c != null) {
                while (c.moveToNext()) {
                    Msg m = new Msg();
                    long mmsId = c.getLong(0);
                    m.id = "m" + mmsId;
                    m.threadId = c.getLong(1);
                    m.date = c.getLong(2) * 1000L;
                    m.mine = c.getInt(3) != 1;
                    m.unread = c.getInt(4) == 0 && !m.mine;
                    MmsContent content = readMmsParts(cr, mmsId, true);
                    m.body = content.text;
                    m.image = content.image;
                    m.address = mmsAddress(cr, mmsId, m.mine);
                    all.add(m);
                }
            }
        } catch (Exception ignored) {}

        Collections.sort(all, Comparator.comparingLong(a -> a.date));

        JSArray out = new JSArray();
        for (Msg m : all) {
            JSObject o = new JSObject();
            o.put("id", m.id);
            o.put("body", m.body == null ? "" : m.body);
            o.put("time", m.date);
            o.put("mine", m.mine);
            o.put("unread", m.unread);
            if (m.address != null && !m.address.isEmpty()) o.put("address", m.address);
            if (m.image != null) o.put("image", m.image);
            out.put(o);
        }
        JSObject ret = new JSObject();
        ret.put("messages", out);
        call.resolve(ret);
    }

    // ------------------------------------------------------------------ send

    @PluginMethod
    public void sendSms(PluginCall call) {
        if (!granted("sms")) {
            call.reject("SMS permission not granted");
            return;
        }
        String address = call.getString("address");
        String body = call.getString("body");
        if (address == null || address.trim().isEmpty() || body == null || body.isEmpty()) {
            call.reject("address and body are required");
            return;
        }
        try {
            SmsManager manager = getContext().getSystemService(SmsManager.class);
            if (manager == null) manager = SmsManager.getDefault();
            ArrayList<String> parts = manager.divideMessage(body);
            if (parts.size() > 1) {
                manager.sendMultipartTextMessage(address, null, parts, null, null);
            } else {
                manager.sendTextMessage(address, null, body, null, null);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not send SMS: " + e.getMessage());
        }
    }

    // -------------------------------------------------------------- contacts

    @PluginMethod
    public void getContacts(PluginCall call) {
        if (!granted("contacts")) {
            call.reject("Contacts permission not granted");
            return;
        }
        ContentResolver cr = getContext().getContentResolver();
        Map<String, JSObject> seen = new LinkedHashMap<>();
        String[] proj = {
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER,
            ContactsContract.CommonDataKinds.Phone.PHOTO_THUMBNAIL_URI,
            ContactsContract.CommonDataKinds.Phone.PHOTO_URI,
            ContactsContract.CommonDataKinds.Phone.CONTACT_ID
        };
        try (Cursor c = cr.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                proj,
                null,
                null,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " COLLATE NOCASE ASC")) {
            if (c != null) {
                while (c.moveToNext()) {
                    String name = c.getString(0);
                    String number = c.getString(1);
                    if (number == null || number.trim().isEmpty()) continue;
                    String key = number.replaceAll("[^0-9+]", "");
                    if (seen.containsKey(key)) continue;
                    String thumb = c.getString(2);
                    String full = c.getString(3);
                    long contactId = c.getLong(4);
                    JSObject o = new JSObject();
                    o.put("id", contactId + ":" + seen.size());
                    o.put("name", name == null || name.isEmpty() ? number : name);
                    o.put("phone", number);
                    String photo = loadPhoto(cr, thumb != null ? thumb : full, 64, 60);
                    if (photo != null) o.put("photo", photo);
                    seen.put(key, o);
                }
            }
        } catch (Exception ignored) {}
        JSArray arr = new JSArray();
        for (JSObject o : seen.values()) arr.put(o);
        JSObject ret = new JSObject();
        ret.put("contacts", arr);
        call.resolve(ret);
    }

    // --------------------------------------------------------------- helpers

    private String[] lookupContact(ContentResolver cr, String address, int size) {
        if (address == null || address.isEmpty()) return new String[] { null, null };
        if (contactCache.containsKey(address)) return contactCache.get(address);
        String name = null;
        String photo = null;
        try {
            Uri uri = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(address)
            );
            String[] proj = {
                ContactsContract.PhoneLookup.DISPLAY_NAME,
                ContactsContract.PhoneLookup.PHOTO_THUMBNAIL_URI,
                ContactsContract.PhoneLookup.PHOTO_URI
            };
            try (Cursor c = cr.query(uri, proj, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    name = c.getString(0);
                    String thumb = c.getString(1);
                    String full = c.getString(2);
                    photo = loadPhoto(cr, thumb != null ? thumb : full, size, 70);
                }
            }
        } catch (Exception ignored) {}
        String[] result = new String[] { name, photo };
        contactCache.put(address, result);
        return result;
    }

    private String loadPhoto(ContentResolver cr, String uriString, int maxDim, int quality) {
        if (uriString == null || uriString.isEmpty()) return null;
        if (photoCache.containsKey(uriString)) return photoCache.get(uriString);
        String data = null;
        try {
            data = toDataUri(Uri.parse(uriString), maxDim, quality);
        } catch (Exception ignored) {}
        photoCache.put(uriString, data);
        return data;
    }

    private String toDataUri(Uri uri, int maxDim, int quality) {
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) return null;
            ByteArrayOutputStream raw = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            int total = 0;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > 12_000_000) return null;
                raw.write(buf, 0, n);
            }
            byte[] bytes = raw.toByteArray();
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
            if (opts.outWidth <= 0 || opts.outHeight <= 0) return null;
            int sample = 1;
            while (opts.outWidth / (sample * 2) >= maxDim && opts.outHeight / (sample * 2) >= maxDim) {
                sample *= 2;
            }
            opts.inJustDecodeBounds = false;
            opts.inSampleSize = sample;
            Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
            if (bmp == null) return null;
            float scale = Math.min(1f, (float) maxDim / Math.max(bmp.getWidth(), bmp.getHeight()));
            if (scale < 1f) {
                bmp = Bitmap.createScaledBitmap(
                    bmp,
                    Math.max(1, Math.round(bmp.getWidth() * scale)),
                    Math.max(1, Math.round(bmp.getHeight() * scale)),
                    true
                );
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, quality, out);
            return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        }
    }

    private static class MmsContent {
        String text = "";
        String image = null;
        boolean hasImage = false;
    }

    private MmsContent readMmsParts(ContentResolver cr, long mmsId, boolean withImage) {
        MmsContent content = new MmsContent();
        try (Cursor c = cr.query(
                MMS_PART_URI,
                new String[] { "_id", "ct", "text" },
                "mid = ?",
                new String[] { String.valueOf(mmsId) },
                null)) {
            if (c == null) return content;
            while (c.moveToNext()) {
                long partId = c.getLong(0);
                String ct = c.getString(1);
                Uri partUri = ContentUris.withAppendedId(MMS_PART_URI, partId);
                if ("text/plain".equals(ct)) {
                    String text = null;
                    try {
                        text = c.getString(2);
                    } catch (Exception ignored) {}
                    if (text == null) text = readPartText(partUri);
                    if (text != null) {
                        if (!content.text.isEmpty()) content.text += "\n";
                        content.text += text;
                    }
                } else if (ct != null && ct.startsWith("image/")) {
                    content.hasImage = true;
                    if (withImage && content.image == null) {
                        content.image = toDataUri(partUri, 900, 70);
                    }
                }
            }
        } catch (Exception ignored) {}
        return content;
    }

    private String readPartText(Uri partUri) {
        try (InputStream in = getContext().getContentResolver().openInputStream(partUri)) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    private String mmsAddress(ContentResolver cr, long mmsId, boolean mine) {
        String fallback = null;
        try (Cursor c = cr.query(
                Uri.parse("content://mms/" + mmsId + "/addr"),
                new String[] { "address", "type" },
                null,
                null,
                null)) {
            if (c == null) return null;
            while (c.moveToNext()) {
                String address = c.getString(0);
                int type = c.getInt(1);
                if (address == null || address.isEmpty()) continue;
                if (type == 137 && !mine) return address;
                if (type == 151 && mine) return address;
                if (fallback == null) fallback = address;
            }
        } catch (Exception ignored) {}
        return fallback;
    }
}
