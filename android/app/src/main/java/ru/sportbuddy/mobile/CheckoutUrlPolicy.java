package ru.sportbuddy.mobile;

final class CheckoutUrlPolicy {
    private CheckoutUrlPolicy() {}
    static boolean allowed(String url) {
        return url!=null && url.matches("https://sportbuddy78\\.pro/pay/[a-f0-9]{64}");
    }
}
