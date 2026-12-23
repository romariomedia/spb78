package ru.sportbuddy.mobile;
import org.junit.Test;
import static org.junit.Assert.*;
public class CheckoutUrlPolicyTest {
 @Test public void onlyExactFirstPartyPaymentHandoff(){
  String url="https://sportbuddy78.pro/pay/"+new String(new char[64]).replace('\0','a');
  assertTrue(CheckoutUrlPolicy.allowed(url));
  assertFalse(CheckoutUrlPolicy.allowed(url+"?foo=bar"));
  assertFalse(CheckoutUrlPolicy.allowed(url+"\n"));
  assertFalse(CheckoutUrlPolicy.allowed(url.replace("https","http")));
  assertFalse(CheckoutUrlPolicy.allowed(url.replace("sportbuddy78.pro","sportbuddy78.pro.evil.test")));
  assertFalse(CheckoutUrlPolicy.allowed(url.replace("/pay/","/admin/")));
  assertFalse(CheckoutUrlPolicy.allowed(null));
 }
}
